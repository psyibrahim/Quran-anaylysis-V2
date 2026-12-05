import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { MushafRasmRulesConfig } from '../../search';

interface MushafRasmSettingsPanelProps {
  rules: MushafRasmRulesConfig;
  onUpdateRule: <K extends keyof MushafRasmRulesConfig>(
    key: K,
    value: MushafRasmRulesConfig[K]
  ) => void;
  onResetDefaults: () => void;
  onClose?: () => void;
}

type RasmBooleanRuleKey = Exclude<keyof MushafRasmRulesConfig, 'matchScope'>;

interface RasmRuleRowSpec {
  key: RasmBooleanRuleKey;
  title: string;
  shortHint: string;
  specimen: string;
}

const MUSHAF_RASM_RULE_ROWS: readonly RasmRuleRowSpec[] = [
  {
    key: 'unifyAlef',
    title: 'توحيد الألفات',
    shortHint: 'تطابق صور الألف الخمس دون الألف الخنجرية (ـٰ)',
    specimen: 'ا ٱ أ إ آ',
  },
  {
    key: 'unifyHamzaSeats',
    title: 'توحيد كراسي الهمزة',
    shortHint: 'تكافؤ صور الهمزة دون حذفها أو خلطها بحرف آخر',
    specimen: 'ء أ إ ؤ ئ ـٔ ـٕ',
  },
  {
    key: 'unifyAlifMaqsuraWithAlef',
    title: 'توحيد الألف المقصورة والألف',
    shortHint: 'مثل: هُدًى ↔ هدا باستقلال عن الألفات والهمزات',
    specimen: 'ى ↔ ا',
  },
  {
    key: 'unifyTaaMaftuhaAndMarbuta',
    title: 'توحيد التاء المفتوحة والمربوطة',
    shortHint: 'مثل: رَحْمَتَ ↔ رحمة دون خلطها بالهاء (ه)',
    specimen: 'ت ↔ ة',
  },
];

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

export const MushafRasmSettingsPanel: React.FC<MushafRasmSettingsPanelProps> = ({
  rules,
  onUpdateRule,
  onResetDefaults,
  onClose,
}) => {
  return (
    <div
      dir="rtl"
      data-testid="mushaf-rasm-settings-panel"
      className="@container flex flex-col flex-1 min-h-0 bg-[var(--ortho-bg-primary)] font-sans-arabic text-[var(--ortho-text-primary)]"
    >
      {/* Single Main Window Header matching OrthographicSettingsPanel */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 border-b border-[var(--color-border)]">
        <h3 className="font-bold text-[var(--ortho-text-primary)] text-sm leading-tight">
          إعدادات رسم المصحف
        </h3>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            data-testid="reset-rasm-settings-btn"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ortho-text-secondary)] hover:text-[var(--color-primary)] dark:hover:text-[#8CC6BF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>الافتراضي (محافظ)</span>
          </button>

          {onClose && (
            <button
              type="button"
              data-testid="close-rasm-settings-btn"
              onClick={onClose}
              aria-label="إغلاق إعدادات رسم المصحف"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ortho-text-secondary)] hover:text-[var(--ortho-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 rounded-xs cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          )}
        </div>
      </header>

      {/* Body: Flat Research Inspector Sheet matching OrthographicSettingsPanel */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        <div className="grid grid-cols-1 @[680px]:grid-cols-12 gap-y-4 @[680px]:gap-x-6 items-start">
          {/* Column 1 (Start): 4 Independent Rasm Normalization Rows */}
          <section
            aria-labelledby="rasm-rules-heading"
            className="@[680px]:col-span-7 space-y-1 min-w-0"
          >
            <h4
              id="rasm-rules-heading"
              className="text-[11px] font-bold text-[var(--ortho-text-secondary)] pb-1 border-b border-[var(--color-border)]"
            >
              قواعد التطبيع الحرفي في الرسم العثماني
            </h4>

            <div
              data-testid="rasm-normalization-rules-list"
              className="divide-y divide-[var(--ortho-border-subtle)]"
            >
              {MUSHAF_RASM_RULE_ROWS.map(item => {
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
                        <span
                          className="font-quran text-[15px] leading-none text-[var(--ortho-text-secondary)] opacity-80"
                          lang="ar"
                        >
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

          {/* Column 2 (End): Match Scope + Minimal Preservation Reference */}
          <div className="@[680px]:col-span-5 space-y-4 @[680px]:border-r @[680px]:border-[var(--color-border)] @[680px]:pr-5 min-w-0">
            <section aria-labelledby="rasm-match-scope-heading" className="space-y-1.5">
              <h4
                id="rasm-match-scope-heading"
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
                    data-testid="rasm-match-scope-partial"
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
                    data-testid="rasm-match-scope-whole-word"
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

            <section aria-labelledby="rasm-invariants-heading" className="space-y-1.5">
              <h4
                id="rasm-invariants-heading"
                className="text-[11px] font-bold text-[var(--ortho-text-secondary)] pb-1 border-b border-[var(--color-border)]"
              >
                ثوابت القراءة والاستعلام
              </h4>

              <div className="divide-y divide-[var(--ortho-border-subtle)] text-[11px] text-[var(--ortho-text-secondary)] opacity-85 leading-snug">
                <div className="py-1.5">
                  تُهمل الحركات وعلامات التشكيل دائمًا مع الحفاظ على النص العثماني والألف الخنجرية (ـٰ).
                </div>
                <div className="py-1.5">
                  الفاصل <span className="font-mono font-bold text-[var(--ortho-text-primary)]">/</span> يفصل كلمات مستقلة، والمسافة في نهاية الكلمة تثبّت حدودها.
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
