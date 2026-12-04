import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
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

interface RuleRowSpec {
  key: NormalizationRuleKey;
  title: string;
  shortHint: string;
  specimen: string;
}

const NORMALIZATION_RULE_ROWS: readonly RuleRowSpec[] = [
  {
    key: 'unifyAlef',
    title: 'توحيد الألفات',
    shortHint: 'تطابق صور الألف الخمس كحرف واحد',
    specimen: 'ا أ إ آ ٱ',
  },
  {
    key: 'unifyTaaMarbutaAndHaa',
    title: 'توحيد التاء المربوطة والهاء',
    shortHint: 'مثل: أمة ↔ أمه',
    specimen: 'ة ↔ ه',
  },
  {
    key: 'unifyAlifMaqsuraAndYaa',
    title: 'توحيد الألف المقصورة والياء',
    shortHint: 'مثل: على ↔ علي',
    specimen: 'ى ↔ ي',
  },
  {
    key: 'ignoreDiacriticsAndMarks',
    title: 'تجاهل التشكيل وعلامات الضبط',
    shortHint: 'إهمال الحركات (بِسْمِ ← بسم)',
    specimen: 'عَلِيمٌ ← عليم',
  },
];

const SHORT_HAMZA_LABELS: Record<HamzaFormSymbol, string> = {
  '\u0621': 'على السطر',
  '\u0623': 'فوق ألف',
  '\u0625': 'تحت ألف',
  '\u0624': 'على واو',
  '\u0626': 'على ياء',
  '\u0654': 'فوقية',
  '\u0655': 'تحتية',
};

function describePresetRules(preset: OrthographicPreset): string {
  const { rules } = preset;
  const parts: string[] = [];
  parts.push(rules.unifyAlef ? 'ألفات موحّدة' : 'ألفات مميّزة');
  if (rules.unifyTaaMarbutaAndHaa) parts.push('ة↔ه');
  if (rules.unifyAlifMaqsuraAndYaa) parts.push('ى↔ي');
  if (rules.ignoreDiacriticsAndMarks) parts.push('بلا تشكيل');
  const hamza = summarizeHamzaConfig(getEffectiveHamzaConfig(rules), { compact: true });
  parts.push(hamza.shortLabel);
  parts.push(rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'جزئي');
  return parts.join(' · ');
}

interface CompactSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

const CompactSwitch: React.FC<CompactSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <span className="relative inline-flex items-center shrink-0">
    <input
      type="checkbox"
      checked={checked}
      aria-label={ariaLabel}
      onChange={e => onChange(e.target.checked)}
      className="peer sr-only"
    />
    <span
      aria-hidden="true"
      className={`w-8 h-[18px] rounded-full p-0.5 flex items-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--color-primary)]/45 ${
        checked
          ? 'bg-[var(--color-primary)] justify-end'
          : 'bg-[var(--color-border)] justify-start'
      }`}
    >
      <span className="w-3.5 h-3.5 rounded-full bg-[var(--ortho-bg-primary)] shadow-2xs transition-transform" />
    </span>
  </span>
);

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
    emitHamzaUpdate(createHamzaGroupFromSelection(activeHamza, draftSymbols));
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

  const renderPresetsSection = () => (
    <section aria-labelledby="presets-section-heading" className="space-y-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--color-border)]">
        <h4
          id="presets-section-heading"
          className="text-[11px] font-bold text-[var(--ortho-text-secondary)]"
        >
          المعايير الجاهزة والمحفوظة
        </h4>
        <button
          type="button"
          aria-expanded={isSaveFormOpen}
          onClick={() => setIsSaveFormOpen(v => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-primary)] dark:text-[#8CC6BF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>{savedNotice ? 'تم الحفظ' : 'حفظ الحالي'}</span>
        </button>
      </div>

      {isSaveFormOpen && (
        <form onSubmit={handleSave} className="flex items-center gap-1.5 py-1">
          <input
            type="text"
            value={newPresetName}
            onChange={e => setNewPresetName(e.target.value)}
            placeholder="اسم المعيار المخصص..."
            autoFocus
            className="flex-1 min-w-0 h-7 px-2 rounded-[4px] border border-[var(--color-border)] bg-transparent text-xs text-[var(--ortho-text-primary)] placeholder:text-[var(--ortho-text-secondary)]/55 focus:outline-none focus:border-[var(--color-primary)]"
          />
          <button
            type="submit"
            disabled={!newPresetName.trim()}
            className="h-7 px-2.5 rounded-[4px] bg-[var(--color-primary)] text-[var(--ortho-text-on-primary)] text-[11px] font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            حفظ
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSaveFormOpen(false);
              setNewPresetName('');
            }}
            className="h-7 px-2 text-[11px] text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)] cursor-pointer"
          >
            إلغاء
          </button>
        </form>
      )}

      <div className="divide-y divide-[var(--ortho-border-subtle)]">
        {presets.map(preset => {
          const isActive = preset.id === activePresetId;
          const roleNote =
            preset.id === 'builtin_balanced'
              ? 'افتراضي'
              : preset.id === 'builtin_hafs_warsh_compat'
              ? 'قالب اختياري'
              : preset.isBuiltIn
              ? 'قياسي'
              : 'مخصص';
          const summaryText = describePresetRules(preset);

          return (
            <div
              key={preset.id}
              className="flex items-center justify-between gap-2 py-1.5 min-w-0"
            >
              <button
                type="button"
                aria-pressed={isActive}
                title={`${preset.name} — ${summaryText}`}
                onClick={() => {
                  setDraftSymbols([]);
                  onApplyPreset(preset);
                }}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 text-right cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-3 h-3 rounded-full border flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'border-[var(--color-primary)]'
                        : 'border-[var(--color-border)] group-hover:border-[var(--color-primary)]/60'
                    }`}
                  >
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                    )}
                  </span>
                  <span
                    className={`text-xs truncate ${
                      isActive
                        ? 'font-bold text-[var(--color-primary)] dark:text-[#8CC6BF]'
                        : 'font-medium text-[var(--ortho-text-primary)] group-hover:text-[var(--color-primary)] dark:group-hover:text-[#8CC6BF]'
                    }`}
                  >
                    {preset.name}
                  </span>
                  <span className="text-[10px] text-[var(--ortho-text-secondary)] opacity-65 shrink-0">
                    {roleNote}
                  </span>
                </span>

                <span className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-65 truncate max-w-[46%] hidden @[400px]:inline">
                  {summaryText}
                </span>
              </button>

              {!preset.isBuiltIn && (
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  title={`حذف "${preset.name}"`}
                  aria-label={`حذف مجموعة "${preset.name}"`}
                  className="p-1 text-[var(--ortho-text-secondary)] opacity-65 hover:opacity-100 hover:text-[#9F1239] dark:hover:text-[#FDA4AF] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div
      dir="rtl"
      data-testid="orthographic-settings-panel"
      className="@container flex flex-col flex-1 min-h-0 bg-[var(--ortho-bg-primary)] font-sans-arabic text-[var(--ortho-text-primary)]"
    >
      {/* Single Main Window Header */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 border-b border-[var(--color-border)]">
        <h3 className="font-bold text-[var(--ortho-text-primary)] text-sm leading-tight">
          إعدادات الإملاء
        </h3>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftSymbols([]);
              onResetDefaults();
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ortho-text-secondary)] hover:text-[var(--color-primary)] dark:hover:text-[#8CC6BF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>الافتراضي (صارم)</span>
          </button>

          {onClose && (
            <button
              type="button"
              data-testid="close-orthographic-settings-btn"
              onClick={onClose}
              aria-label="إغلاق إعدادات الإملاء"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          )}
        </div>
      </header>

      {/* Minimalist Text Tab Bar */}
      <nav
        role="tablist"
        aria-label="واجهات إعدادات الإملاء"
        onKeyDown={handleTabKeyDown}
        className="shrink-0 flex items-center gap-5 px-4 border-b border-[var(--color-border)]"
      >
        <button
          type="button"
          id="ortho-tab-normalization"
          data-testid="ortho-tab-normalization"
          role="tab"
          aria-selected={activeTab === 'normalization'}
          aria-controls="ortho-panel-normalization"
          onClick={() => setActiveTab('normalization')}
          className={`py-2 border-b-2 text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/40 ${
            activeTab === 'normalization'
              ? 'border-[var(--color-primary)] text-[var(--color-primary)] dark:text-[#8CC6BF] font-bold'
              : 'border-transparent text-[var(--ortho-text-secondary)] opacity-75 hover:opacity-100'
          }`}
        >
          المطابقة والتطبيع
        </button>

        <button
          type="button"
          id="ortho-tab-hamza"
          data-testid="ortho-tab-hamza"
          role="tab"
          aria-selected={activeTab === 'hamza'}
          aria-controls="ortho-panel-hamza"
          onClick={() => setActiveTab('hamza')}
          className={`py-2 border-b-2 text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/40 ${
            activeTab === 'hamza'
              ? 'border-[var(--color-primary)] text-[var(--color-primary)] dark:text-[#8CC6BF] font-bold'
              : 'border-transparent text-[var(--ortho-text-secondary)] opacity-75 hover:opacity-100'
          }`}
        >
          الهمزة وجسور الرواية
        </button>
      </nav>

      {/* Body: Flat Research Inspector Sheet */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        {/* View 1: Matching & Normalization */}
        {activeTab === 'normalization' && (
          <div
            role="tabpanel"
            id="ortho-panel-normalization"
            data-testid="ortho-panel-normalization"
            aria-labelledby="ortho-tab-normalization"
            className="grid grid-cols-1 @[680px]:grid-cols-12 gap-y-4 @[680px]:gap-x-6 items-start"
          >
            {/* Column 1 (Start): Letter & Diacritics Normalization Rows */}
            <section
              aria-labelledby="ortho-rules-heading"
              className="@[680px]:col-span-7 space-y-1 min-w-0"
            >
              <h4
                id="ortho-rules-heading"
                className="text-[11px] font-bold text-[var(--ortho-text-secondary)] pb-1 border-b border-[var(--color-border)]"
              >
                قواعد التطبيع الحرفي والضبط
              </h4>

              <div
                data-testid="normalization-rules-grid"
                className="divide-y divide-[var(--ortho-border-subtle)]"
              >
                {NORMALIZATION_RULE_ROWS.map(item => {
                  const checked = rules[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-2 cursor-pointer select-none"
                    >
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-xs font-semibold text-[var(--ortho-text-primary)]">
                            {item.title}
                          </span>
                          <span className="font-quran text-[15px] leading-none text-[var(--ortho-text-secondary)] opacity-80" lang="ar">
                            {item.specimen}
                          </span>
                        </span>
                        <span className="block text-[11px] text-[var(--ortho-text-secondary)] opacity-75 leading-snug">
                          {item.shortHint}
                        </span>
                      </span>

                      <CompactSwitch
                        checked={checked}
                        onChange={val => onUpdateRule(item.key, val)}
                      />
                    </label>
                  );
                })}
              </div>
            </section>

            {/* Column 2 (End): Match Scope + Presets */}
            <div className="@[680px]:col-span-5 space-y-4 @[680px]:border-r @[680px]:border-[var(--color-border)] @[680px]:pr-5 min-w-0">
              {/* Match Scope Setting Row */}
              <section aria-labelledby="match-scope-heading" className="space-y-1.5">
                <h4
                  id="match-scope-heading"
                  className="text-[11px] font-bold text-[var(--ortho-text-secondary)] pb-1 border-b border-[var(--color-border)]"
                >
                  نطاق المطابقة داخل الكلمات
                </h4>

                <div className="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span className="text-[11px] text-[var(--ortho-text-secondary)] opacity-80">
                    حدود مطابقة الاستعلام
                  </span>

                  <div className="inline-flex rounded-[4px] border border-[var(--color-border)] p-0.5 shrink-0">
                    <button
                      type="button"
                      aria-pressed={rules.matchScope === 'partial'}
                      onClick={() => onUpdateRule('matchScope', 'partial')}
                      className={`h-6 px-2 rounded-[3px] text-[11px] transition-colors cursor-pointer ${
                        rules.matchScope === 'partial'
                          ? 'bg-[var(--color-primary)] text-[var(--ortho-text-on-primary)] font-bold'
                          : 'text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)]'
                      }`}
                    >
                      جزئية داخل الكلمات
                    </button>
                    <button
                      type="button"
                      aria-pressed={rules.matchScope === 'whole_word'}
                      onClick={() => onUpdateRule('matchScope', 'whole_word')}
                      className={`h-6 px-2 rounded-[3px] text-[11px] transition-colors cursor-pointer ${
                        rules.matchScope === 'whole_word'
                          ? 'bg-[var(--color-primary)] text-[var(--ortho-text-on-primary)] font-bold'
                          : 'text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)]'
                      }`}
                    >
                      كلمة كاملة فقط
                    </button>
                  </div>
                </div>
              </section>

              {renderPresetsSection()}
            </div>
          </div>
        )}

        {/* View 2: Hamza & Riwayah Bridges */}
        {activeTab === 'hamza' && (
          <div
            role="tabpanel"
            id="ortho-panel-hamza"
            data-testid="ortho-panel-hamza"
            aria-labelledby="ortho-tab-hamza"
            className="grid grid-cols-1 @[700px]:grid-cols-12 gap-y-4 @[700px]:gap-x-6 items-start"
          >
            {/* Column 1 (Start): 7 Hamza Symbols & Equivalence Groups */}
            <section
              aria-labelledby="hamza-section-heading"
              className="@[700px]:col-span-7 space-y-2.5 min-w-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1 border-b border-[var(--color-border)]">
                <div className="flex flex-wrap items-baseline gap-x-1.5 min-w-0">
                  <h4
                    id="hamza-section-heading"
                    className="text-[11px] font-bold text-[var(--ortho-text-secondary)]"
                  >
                    تخصيص الهمزة وجسور الرواية
                  </h4>
                  <span
                    data-testid="hamza-active-summary"
                    className="text-[11px] text-[var(--ortho-text-secondary)] opacity-75"
                  >
                    — {hamzaSummary.shortLabel}
                  </span>
                </div>

                {!hamzaSummary.isStrict && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSymbols([]);
                      emitHamzaUpdate(cloneStrictHamzaConfig());
                    }}
                    className="text-[11px] font-semibold text-[var(--color-primary)] dark:text-[#8CC6BF] hover:underline cursor-pointer shrink-0"
                  >
                    إعادة الهمزة للصارم
                  </button>
                )}
              </div>

              {/* Unified 7-Symbol Segmented Bar */}
              <div className="space-y-1.5">
                <div
                  data-testid="hamza-symbols-row"
                  className="grid grid-cols-4 @[440px]:grid-cols-7 gap-px bg-[var(--color-border)] border border-[var(--color-border)] rounded-[4px] overflow-hidden"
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
                        aria-label={meta.name}
                        aria-pressed={isSelected}
                        onClick={() => handleToggleDraftSymbol(meta.symbol)}
                        className={`flex flex-col items-center justify-center py-1.5 px-1 text-center transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/45 ${
                          isSelected
                            ? 'bg-[var(--color-primary)] text-[var(--ortho-text-on-primary)]'
                            : inGroup
                            ? 'bg-[var(--ortho-bg-gold-soft)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)]'
                            : 'bg-[var(--ortho-bg-primary)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)]'
                        }`}
                      >
                        <span className="font-quran text-[19px] leading-[1.3]" lang="ar">
                          {meta.displayGlyph}
                        </span>
                        <span className="text-[9.5px] leading-tight opacity-85 truncate max-w-full">
                          {SHORT_HAMZA_LABELS[meta.symbol]}
                          {inGroup && !isSelected ? ` (${groupIdx + 1})` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Selection Builder Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-0.5">
                  <div className="text-[var(--ortho-text-secondary)] opacity-85 min-w-0">
                    {draftSymbols.length === 0 ? (
                      <span>اختر صورتين فأكثر للجمع في مجموعة تكافؤ.</span>
                    ) : draftSymbols.length === 1 ? (
                      <span>
                        المختار:{' '}
                        <strong className="font-quran text-base text-[var(--ortho-text-primary)]">
                          {formatHamzaSymbolToken(draftSymbols[0])}
                        </strong>{' '}
                        — اختر صورة ثانية
                      </span>
                    ) : (
                      <span>
                        المجموعة:{' '}
                        <strong className="font-quran text-base text-[var(--ortho-text-primary)]">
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
                        className="text-[11px] text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={draftSymbols.length < 2}
                      onClick={handleCreateGroup}
                      className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[4px] bg-[var(--color-primary)] text-[var(--ortho-text-on-primary)] font-bold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-opacity"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إنشاء مجموعة</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Equivalence Groups (Flat Hairline List) */}
              <div className="space-y-1 pt-1 border-t border-[var(--ortho-border-subtle)]">
                <div className="text-[11px] font-bold text-[var(--ortho-text-secondary)]">
                  مجموعات التكافؤ الفعّالة
                </div>

                {activeHamza.equivalenceGroups.length === 0 ? (
                  <p className="text-[11px] text-[var(--ortho-text-secondary)] opacity-75 py-1 m-0">
                    لا توجد مجموعات تكافؤ — جميع صور الهمزة السبع تُعامل باستقلال تام.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--ortho-border-subtle)]">
                    {activeHamza.equivalenceGroups.map((group, groupIndex) => (
                      <div
                        key={`${groupIndex}-${group.join('')}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-[11px] font-semibold text-[var(--ortho-text-secondary)]">
                            {groupIndex + 1}.
                          </span>
                          {group.map(sym => (
                            <span
                              key={sym}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-[var(--ortho-bg-secondary)] text-[var(--ortho-text-primary)]"
                            >
                              <span className="font-quran text-base leading-none" lang="ar">
                                {formatHamzaSymbolToken(sym)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  emitHamzaUpdate(removeSymbolFromHamzaGroup(activeHamza, sym))
                                }
                                title={`فصل ${formatHamzaSymbolToken(sym)}`}
                                aria-label={`فصل ${formatHamzaSymbolToken(sym)} من المجموعة ${groupIndex + 1}`}
                                className="text-[var(--ortho-text-secondary)] opacity-65 hover:opacity-100 hover:text-[#9F1239] dark:hover:text-[#FDA4AF] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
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
                              className="h-6 px-1.5 rounded-[4px] border border-[var(--color-border)] bg-transparent text-[11px] text-[var(--ortho-text-secondary)] cursor-pointer"
                            >
                              <option value="">+ ضم صورة</option>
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
                            className="text-[11px] text-[var(--ortho-text-secondary)] hover:text-[#9F1239] dark:hover:text-[#FDA4AF] cursor-pointer"
                          >
                            فك
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Column 2 (End): Independent Riwayah Bridges, Precedence, Presets */}
            <div className="@[700px]:col-span-5 space-y-3.5 @[700px]:border-r @[700px]:border-[var(--color-border)] @[700px]:pr-5 min-w-0">
              {/* Independent Riwayah Bridges */}
              <section aria-labelledby="riwayah-bridges-heading" className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 pb-1 border-b border-[var(--color-border)]">
                  <h4
                    id="riwayah-bridges-heading"
                    className="text-[11px] font-bold text-[var(--ortho-text-secondary)]"
                  >
                    جسور الرواية المستقلة
                  </h4>
                  <span className="text-[10px] text-[var(--ortho-text-secondary)] opacity-70">
                    بلا تعدٍّ عبر المجموعات
                  </span>
                </div>

                <div className="divide-y divide-[var(--ortho-border-subtle)]">
                  <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer select-none">
                    <span className="min-w-0">
                      <span className="text-xs font-semibold text-[var(--ortho-text-primary)]">
                        جسر الواو (ؤ ↔ و)
                      </span>
                      <span className="block text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                        المؤمنون / المومنون
                      </span>
                    </span>
                    <CompactSwitch
                      checked={activeHamza.riwayahBridges.wawBridge}
                      onChange={val => emitHamzaUpdate(setHamzaWawBridge(activeHamza, val))}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer select-none">
                    <span className="min-w-0">
                      <span className="text-xs font-semibold text-[var(--ortho-text-primary)]">
                        جسر الياء (ئ ↔ ي)
                      </span>
                      <span className="block text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                        بئر / بير
                      </span>
                    </span>
                    <CompactSwitch
                      checked={activeHamza.riwayahBridges.yaaBridge}
                      onChange={val => emitHamzaUpdate(setHamzaYaaBridge(activeHamza, val))}
                    />
                  </label>
                </div>

                <p className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75 leading-snug pt-0.5 m-0">
                  مع {'{ء، ؤ}'} وجسر الواو: ء يطابق ؤ · ؤ يطابق و · ء لا يطابق و.
                </p>
              </section>

              {/* Alef & Hamza Precedence Disclosure */}
              <section
                aria-labelledby="alef-precedence-heading"
                className="border-t border-[var(--ortho-border-subtle)] pt-2"
              >
                <button
                  type="button"
                  id="alef-precedence-heading"
                  aria-expanded={isAdvancedOpen}
                  onClick={() => setIsAdvancedOpen(v => !v)}
                  className="w-full flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ortho-text-primary)] hover:text-[var(--color-primary)] dark:hover:text-[#8CC6BF] cursor-pointer text-right"
                >
                  <span className="min-w-0 leading-snug">
                    تفاصيل متقدمة: أسبقية أ وإ عند تفعيل «توحيد الألفات»
                  </span>
                  {isAdvancedOpen ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  )}
                </button>

                {isAdvancedOpen && (
                  <div className="pt-2 space-y-1.5">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="alefHamzaPrecedence"
                        checked={activeHamza.alefHamzaPrecedence === 'alef_wins_when_unified'}
                        onChange={() =>
                          emitHamzaUpdate(
                            setHamzaAlefPrecedence(activeHamza, 'alef_wins_when_unified')
                          )
                        }
                        className="mt-0.5 accent-[var(--color-primary)] shrink-0"
                      />
                      <span className="text-[11px] leading-snug">
                        <strong className="font-semibold text-[var(--ortho-text-primary)]">
                          أسبقية توحيد الألف (الافتراضي):
                        </strong>{' '}
                        <span className="text-[var(--ortho-text-secondary)] opacity-80">
                          تخضع أ وإ لتوحيد الألف (ا).
                        </span>
                      </span>
                    </label>

                    <label className="flex items-start gap-2 cursor-pointer">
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
                        className="mt-0.5 accent-[var(--color-primary)] shrink-0"
                      />
                      <span className="text-[11px] leading-snug">
                        <strong className="font-semibold text-[var(--ortho-text-primary)]">
                          أسبقية مجموعة الهمزة:
                        </strong>{' '}
                        <span className="text-[var(--ortho-text-secondary)] opacity-80">
                          تتبع أ وإ مجموعتها وتبقى آ وٱ موحّدة.
                        </span>
                      </span>
                    </label>

                    {!rules.unifyAlef && (
                      <div className="text-[10.5px] text-[var(--ortho-text-secondary)] dark:text-[#C5A16A] opacity-85">
                        ملاحظة: «توحيد الألفات» معطّل حالياً، لذا تبقى أ وإ مستقلتين عن ا.
                      </div>
                    )}
                  </div>
                )}
              </section>

              {renderPresetsSection()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
