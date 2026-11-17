import React, { useState } from 'react';
import { Bookmark, Check, RotateCcw, Save, Trash2 } from 'lucide-react';
import { OrthographicPreset, OrthographicRulesConfig } from '../../search';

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
}

interface RuleToggleItem {
  key: Exclude<keyof OrthographicRulesConfig, 'matchScope'>;
  title: string;
  example: string;
}

const RULE_ITEMS: RuleToggleItem[] = [
  {
    key: 'unifyAlef',
    title: 'توحيد الألفات',
    example: 'ا / أ / إ / آ / ٱ',
  },
  {
    key: 'unifyHamzaSeats',
    title: 'توحيد كراسي الهمزة',
    example: 'ؤ ↔ و · ئ / ـٔ ↔ ي',
  },
  {
    key: 'unifyTaaMarbutaAndHaa',
    title: 'توحيد التاء المربوطة والهاء',
    example: 'ة ↔ ه (مثل: أمة / أمه)',
  },
  {
    key: 'unifyAlifMaqsuraAndYaa',
    title: 'توحيد الألف المقصورة والياء',
    example: 'ى ↔ ي (مثل: على / علي)',
  },
  {
    key: 'ignoreDiacriticsAndMarks',
    title: 'تجاهل التشكيل وعلامات الضبط',
    example: 'عند تفعيله تُهمل حتى الحركات المكتوبة في الاستعلام',
  },
];

export const OrthographicSettingsPanel: React.FC<OrthographicSettingsPanelProps> = ({
  rules,
  presets,
  activePresetId,
  onUpdateRule,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onResetDefaults,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewPresetName('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      dir="rtl"
      className="p-3.5 sm:p-4 rounded-[8px] border border-[#B8935F]/45 dark:border-[#C5A16A]/35 bg-[#FAF8F2] dark:bg-[#121C1B] space-y-3.5 text-xs font-sans-arabic shadow-2xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs shrink-0" />
          <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-sm">
            قواعد البحث الإملائي المتقدمة
          </h4>
          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] hidden sm:inline">
            (كل قاعدة تعمل باستقلال تام دون تعديل نص المصحف)
          </span>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>الافتراضي</span>
        </button>
      </div>

      {/* Presets Strip */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
          <Bookmark className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
          <span>مجموعات الإعدادات المحفوظة:</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <div
                key={preset.id}
                className={`inline-flex items-center rounded-[4px] border transition-colors ${
                  isActive
                    ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470]'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                >
                  {preset.name}
                </button>
                {!preset.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    title={`حذف مجموعة "${preset.name}"`}
                    className={`pl-1.5 pr-1 py-1 cursor-pointer transition-colors ${
                      isActive
                        ? 'text-[#F4F0E7]/80 hover:text-white'
                        : 'text-[#7B8885] hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Save Current Config as Custom Preset */}
        <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="اسم مجموعة إعدادات جديدة لحفظها..."
            className="flex-1 min-w-[180px] max-w-xs px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[11px] text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C]"
          />
          <button
            type="submit"
            disabled={!newPresetName.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#B8935F]/20 hover:bg-[#B8935F]/30 border border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A] font-bold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            {savedNotice ? (
              <>
                <Check className="w-3 h-3" />
                <span>تم الحفظ</span>
              </>
            ) : (
              <>
                <Save className="w-3 h-3" />
                <span>حفظ الإعدادات كمجموعة</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* 5 Independent Boolean Rules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
        {RULE_ITEMS.map((item) => {
          const checked = rules[item.key];
          return (
            <label
              key={item.key}
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                checked
                  ? 'bg-[#1A5C5C]/8 dark:bg-[#2B7470]/15 border-[#1A5C5C]/40 dark:border-[#2B7470]/50'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/50'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onUpdateRule(item.key, e.target.checked)}
                className="mt-0.5 accent-[#1A5C5C] dark:accent-[#2B7470] w-3.5 h-3.5 cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                  {item.title}
                </div>
                <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5 truncate">
                  {item.example}
                </div>
              </div>
            </label>
          );
        })}

        {/* 6th Control: Match Scope Switcher */}
        <div className="flex flex-col justify-between p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] gap-1.5">
          <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
            نطاق المطابقة داخل الكلمات
          </div>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
            <button
              type="button"
              onClick={() => onUpdateRule('matchScope', 'partial')}
              className={`px-2 py-1 rounded-[3px] text-[10px] font-bold transition-colors cursor-pointer ${
                rules.matchScope === 'partial'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
              }`}
            >
              جزئية داخل الكلمات
            </button>
            <button
              type="button"
              onClick={() => onUpdateRule('matchScope', 'whole_word')}
              className={`px-2 py-1 rounded-[3px] text-[10px] font-bold transition-colors cursor-pointer ${
                rules.matchScope === 'whole_word'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
              }`}
            >
              كلمة كاملة فقط
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
