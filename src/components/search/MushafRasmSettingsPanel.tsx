import React from 'react';
import { RotateCcw } from 'lucide-react';
import { MushafRasmRulesConfig } from '../../search';

interface MushafRasmSettingsPanelProps {
  rules: MushafRasmRulesConfig;
  onUpdateRule: <K extends keyof MushafRasmRulesConfig>(
    key: K,
    value: MushafRasmRulesConfig[K]
  ) => void;
  onResetDefaults: () => void;
}

interface RasmRuleItem {
  key: keyof MushafRasmRulesConfig;
  title: string;
  charsSummary: string;
  note: string;
}

const MUSHAF_RASM_RULE_ITEMS: RasmRuleItem[] = [
  {
    key: 'unifyAlef',
    title: 'أ. توحيد الألفات',
    charsSummary: 'ا / ٱ / أ / إ / آ',
    note: 'يوحّد صور الألف فقط؛ لا يشمل الألف الخنجرية (ـٰ) ولا يفعّل توحيد الهمزات.',
  },
  {
    key: 'unifyHamzaSeats',
    title: 'ب. توحيد كراسي الهمزة',
    charsSummary: 'ء / أ / إ / ؤ / ئ / ـٔ / ـٕ',
    note: 'يعامل صور الهمزة كمتكافئة دون حذفها أو خلطها بالواو أو الياء أو الألف المجرّدة.',
  },
  {
    key: 'unifyAlifMaqsuraWithAlef',
    title: 'ج. توحيد الألف المقصورة',
    charsSummary: 'ى ↔ ا (مثل: هُدًى ↔ هدا)',
    note: 'يوحّد الألف المقصورة مع الألف المجرّدة فقط، باستقلال تام عن الألفات والهمزات.',
  },
  {
    key: 'unifyTaaMaftuhaAndMarbuta',
    title: 'د. توحيد التاء',
    charsSummary: 'ت ↔ ة (مثل: رَحْمَتَ ↔ رحمة)',
    note: 'يوحّد التاء المفتوحة والمربوطة عند التفعيل فقط، ولا يختلط بالهاء (ه).',
  },
];

export const MushafRasmSettingsPanel: React.FC<MushafRasmSettingsPanelProps> = ({
  rules,
  onUpdateRule,
  onResetDefaults,
}) => {
  const enabledCount = MUSHAF_RASM_RULE_ITEMS.filter(item => rules[item.key]).length;

  return (
    <div
      dir="rtl"
      data-testid="mushaf-rasm-settings-panel"
      className="p-3.5 sm:p-4 rounded-[8px] border border-[#B8935F]/45 dark:border-[#C5A16A]/35 bg-[#FAF8F2] dark:bg-[#121C1B] space-y-3 text-xs font-sans-arabic shadow-2xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#4FB7B2] rounded-xs shrink-0" />
          <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-sm">
            إعدادات التطبيع في رسم المصحف الحقيقي
          </h4>
          <span className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
            {enabledCount === 0
              ? 'الوضع المحافظ (0/4 مفعّل)'
              : `${enabledCount} من 4 خيارات مفعّلة`}
          </span>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          disabled={enabledCount === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>الوضع المحافظ (إيقاف الكل)</span>
        </button>
      </div>

      {/* Preservation Note */}
      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
        الحركات وعلامات التشكيل متجاهَلة دائمًا في نمط رسم المصحف، مع الحفاظ التام على النص العثماني الأصلي وعلامات الرسم (مثل الألف الخنجرية)؛ وكل خيار أدناه يعمل باستقلال كامل عن إعدادات البحث الإملائي.
      </p>

      {/* 4 Independent Boolean Rules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {MUSHAF_RASM_RULE_ITEMS.map((item) => {
          const checked = rules[item.key];
          return (
            <label
              key={item.key}
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                checked
                  ? 'bg-[#1A5C5C]/8 dark:bg-[#2B7470]/15 border-[#1A5C5C]/45 dark:border-[#2B7470]/55'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/50'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onUpdateRule(item.key, e.target.checked)}
                className="mt-0.5 accent-[#1A5C5C] dark:accent-[#2B7470] w-3.5 h-3.5 cursor-pointer shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                    {item.title}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold shrink-0 ${
                      checked
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                        : 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#7B8885] dark:text-[#8B9B96]'
                    }`}
                  >
                    {checked ? 'مفعّل' : 'معطّل'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#1A5C5C] dark:text-[#79A9A0]">
                  {item.charsSummary}
                </div>
                <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] leading-relaxed">
                  {item.note}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
};
