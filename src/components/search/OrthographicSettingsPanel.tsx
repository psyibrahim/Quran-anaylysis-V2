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
}

interface RuleToggleItem {
  key: Exclude<keyof OrthographicRulesConfig, 'matchScope' | 'hamzaConfig' | 'unifyHamzaSeats'>;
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
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      dir="rtl"
      className="p-3.5 sm:p-4 rounded-[8px] border border-[#B8935F]/45 dark:border-[#C5A16A]/35 bg-[#FAF8F2] dark:bg-[#121C1B] space-y-4 text-xs font-sans-arabic shadow-2xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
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
          onClick={() => {
            setDraftSymbols([]);
            onResetDefaults();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>الافتراضي (صارم)</span>
        </button>
      </div>

      {/* Presets Strip */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
          <Bookmark className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
          <span>المعايير الجاهزة والمحفوظة:</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map(preset => {
            const isActive = preset.id === activePresetId;
            const roleNote =
              preset.id === 'builtin_balanced'
                ? 'افتراضي'
                : preset.id === 'builtin_hafs_warsh_compat'
                ? 'قالب اختياري'
                : null;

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
                  onClick={() => {
                    setDraftSymbols([]);
                    onApplyPreset(preset);
                  }}
                  className="px-2.5 py-1 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>{preset.name}</span>
                  {roleNote && (
                    <span
                      className={`text-[10px] font-normal ${
                        isActive
                          ? 'text-[#F4F0E7]/85'
                          : 'text-[#7B8885] dark:text-[#8B9B96]'
                      }`}
                    >
                      ({roleNote})
                    </span>
                  )}
                </button>
                {!preset.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    title={`حذف مجموعة "${preset.name}"`}
                    aria-label={`حذف مجموعة "${preset.name}"`}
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
            onChange={e => setNewPresetName(e.target.value)}
            placeholder="اسم معيار مخصص جديد لحفظه مع إعدادات الهمزة..."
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
                <span>حفظ المعيار</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* 5 Independent Orthographic Rules (4 Booleans + Match Scope) */}
      <div className="space-y-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
        <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
          القواعد الإملائية المستقلة
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {RULE_ITEMS.map(item => {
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
                  onChange={e => onUpdateRule(item.key, e.target.checked)}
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

          {/* 5th Control: Match Scope Switcher */}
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

      {/* Dedicated Hamza Equivalence & Riwayah Bridges Section */}
      <div className="space-y-3 pt-3 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
        {/* Section Header + Active Summary + Strict Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="font-bold text-[12px] text-[#0F1419] dark:text-[#F4F0E7]">
              تخصيص تكافؤ الهمزة وجسور الرواية
            </div>
            <div
              data-testid="hamza-active-summary"
              className="text-[11px] text-[#1A5C5C] dark:text-[#8CC6BF] font-bold leading-snug"
            >
              {hamzaSummary.shortLabel}
            </div>
          </div>

          {!hamzaSummary.isStrict && (
            <button
              type="button"
              onClick={() => {
                setDraftSymbols([]);
                emitHamzaUpdate(cloneStrictHamzaConfig());
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>إعادة الهمزة للصارم</span>
            </button>
          )}
        </div>

        {/* 1. Seven Hamza Symbols Selection & Group Builder */}
        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
              مجموعات تكافؤ صور الهمزة (الرموز السبعة)
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
              كل رمز ينتمي لمجموعة واحدة فقط أو يبقى مستقلاً
            </span>
          </div>

          {/* 7 Interactive Symbol Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            {HAMZA_SYMBOL_META.map(meta => {
              const groupIdx = findSymbolGroupIndex(activeHamza, meta.symbol);
              const isSelected = draftSymbols.includes(meta.symbol);
              const inGroup = groupIdx !== -1;

              return (
                <button
                  key={meta.symbol}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleToggleDraftSymbol(meta.symbol)}
                  className={`flex flex-col items-center justify-center p-2 rounded-[5px] border text-center transition-colors cursor-pointer min-w-0 ${
                    isSelected
                      ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470]'
                      : inGroup
                      ? 'bg-[#B8935F]/12 border-[#B8935F]/55 text-[#0F1419] dark:text-[#F4F0E7]'
                      : 'bg-[#FAF8F2] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/60'
                  }`}
                >
                  <span className="font-quran text-lg leading-tight">
                    {meta.displayGlyph}
                  </span>
                  <span
                    className={`text-[10px] mt-0.5 leading-tight ${
                      isSelected
                        ? 'text-[#F4F0E7]/90'
                        : 'text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  >
                    {meta.name}
                  </span>
                  <span
                    className={`text-[9px] mt-1 font-bold ${
                      isSelected
                        ? 'text-[#F4F0E7]'
                        : inGroup
                        ? 'text-[#8C6B37] dark:text-[#C5A16A]'
                        : 'text-[#7B8885] dark:text-[#8B9B96]'
                    }`}
                  >
                    {isSelected
                      ? 'مختار'
                      : inGroup
                      ? `مجموعة ${groupIdx + 1}`
                      : 'مستقل'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Draft Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
              {draftSymbols.length === 0 ? (
                <span>اختر رمزين أو أكثر أعلاه لتكوين مجموعة تكافؤ.</span>
              ) : draftSymbols.length === 1 ? (
                <span>
                  المختار: <strong className="font-quran text-sm">{formatHamzaSymbolToken(draftSymbols[0])}</strong> — اختر رمزاً ثانياً على الأقل.
                </span>
              ) : (
                <span>
                  المختار ({draftSymbols.length}):{' '}
                  <strong className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    {formatEquivalenceGroup(draftSymbols)}
                  </strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {draftSymbols.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraftSymbols([])}
                  className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] cursor-pointer"
                >
                  إلغاء التحديد
                </button>
              )}
              <button
                type="button"
                disabled={draftSymbols.length < 2}
                onClick={handleCreateGroup}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold text-[11px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>إنشاء مجموعة تكافؤ</span>
              </button>
            </div>
          </div>

          {/* Active Groups List */}
          <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 space-y-1.5">
            <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
              المجموعات النشطة:
            </div>
            {activeHamza.equivalenceGroups.length === 0 ? (
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                لا توجد مجموعات تكافؤ — جميع صور الهمزة السبع تُعامل باستقلال تام.
              </div>
            ) : (
              <div className="space-y-1.5">
                {activeHamza.equivalenceGroups.map((group, groupIndex) => (
                  <div
                    key={`${groupIndex}-${group.join('')}`}
                    className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        مجموعة {groupIndex + 1}:
                      </span>
                      {group.map(sym => (
                        <span
                          key={sym}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]"
                        >
                          <span className="font-quran text-sm leading-none">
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
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {independentSymbols.length > 0 && (
                        <select
                          aria-label={`إضافة رمز مستقل إلى المجموعة ${groupIndex + 1}`}
                          value=""
                          onChange={e => {
                            const val = e.target.value as HamzaFormSymbol;
                            if (!val) return;
                            emitHamzaUpdate(addSymbolToHamzaGroup(activeHamza, val, groupIndex));
                          }}
                          className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[10px] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                        >
                          <option value="">+ ضم رمز مستقل</option>
                          {independentSymbols.map(sym => (
                            <option key={sym} value={sym}>
                              {formatHamzaSymbolToken(sym)}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => emitHamzaUpdate(deleteHamzaGroup(activeHamza, groupIndex))}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-rose-600 cursor-pointer"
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
        </div>

        {/* 2. Independent Waw & Yaa Riwayah Bridges */}
        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
          <div className="space-y-0.5">
            <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
              جسور الواو والياء الاختيارية
            </div>
            <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              الجسر علاقة مباشرة مستقلة عن مجموعات التكافؤ، ولا يؤدي إلى انتقال التكافؤ إلى رموز أخرى.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                activeHamza.riwayahBridges.wawBridge
                  ? 'bg-[#1A5C5C]/8 dark:bg-[#2B7470]/15 border-[#1A5C5C]/40 dark:border-[#2B7470]/50'
                  : 'bg-[#FAF8F2] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/50'
              }`}
            >
              <input
                type="checkbox"
                checked={activeHamza.riwayahBridges.wawBridge}
                onChange={e =>
                  emitHamzaUpdate(setHamzaWawBridge(activeHamza, e.target.checked))
                }
                className="mt-0.5 accent-[#1A5C5C] dark:accent-[#2B7470] w-3.5 h-3.5 cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                  جسر الهمزة على الواو: <span className="font-quran text-sm">ؤ ↔ و</span>
                </div>
                <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                  مطابقة مباشرة بين ؤ والواو فقط (معطّل افتراضياً)
                </div>
              </div>
            </label>

            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                activeHamza.riwayahBridges.yaaBridge
                  ? 'bg-[#1A5C5C]/8 dark:bg-[#2B7470]/15 border-[#1A5C5C]/40 dark:border-[#2B7470]/50'
                  : 'bg-[#FAF8F2] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/50'
              }`}
            >
              <input
                type="checkbox"
                checked={activeHamza.riwayahBridges.yaaBridge}
                onChange={e =>
                  emitHamzaUpdate(setHamzaYaaBridge(activeHamza, e.target.checked))
                }
                className="mt-0.5 accent-[#1A5C5C] dark:accent-[#2B7470] w-3.5 h-3.5 cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                  جسر الهمزة على الياء: <span className="font-quran text-sm">ئ ↔ ي</span>
                </div>
                <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                  مطابقة مباشرة بين ئ والياء فقط (معطّل افتراضياً)
                </div>
              </div>
            </label>
          </div>

          <div className="p-2 rounded-[5px] bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-[10px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">مثال توضيحي:</strong>{' '}
            إذا كانت المجموعة <span className="font-mono">{'{ء، ؤ}'}</span> وجسر الواو مفعّلاً:
            {' '}ء يطابق ؤ · ؤ يطابق و · <strong className="text-[#0F1419] dark:text-[#F4F0E7]">ء لا يطابق و</strong>.
          </div>
        </div>

        {/* 3. Collapsible Advanced Precedence Setting (أ / إ with unifyAlef) */}
        <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
          <button
            type="button"
            aria-expanded={isAdvancedOpen}
            onClick={() => setIsAdvancedOpen(v => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
          >
            <span>
              تفاصيل متقدمة: أسبقية أ وإ عند تفعيل «توحيد الألفات» ({hamzaSummary.precedenceText})
            </span>
            {isAdvancedOpen ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          {isAdvancedOpen && (
            <div className="px-3 pb-3 pt-1 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-start gap-2 p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] cursor-pointer">
                  <input
                    type="radio"
                    name="alefHamzaPrecedence"
                    checked={activeHamza.alefHamzaPrecedence === 'alef_wins_when_unified'}
                    onChange={() =>
                      emitHamzaUpdate(
                        setHamzaAlefPrecedence(activeHamza, 'alef_wins_when_unified')
                      )
                    }
                    className="mt-0.5 accent-[#1A5C5C] cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                      أسبقية توحيد الألف (الافتراضي)
                    </div>
                    <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                      تخضع أ وإ لتوحيد الألف (ا) متى كان مفعّلاً.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] cursor-pointer">
                  <input
                    type="radio"
                    name="alefHamzaPrecedence"
                    checked={activeHamza.alefHamzaPrecedence === 'hamza_group_overrides_alef'}
                    onChange={() =>
                      emitHamzaUpdate(
                        setHamzaAlefPrecedence(activeHamza, 'hamza_group_overrides_alef')
                      )
                    }
                    className="mt-0.5 accent-[#1A5C5C] cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="font-bold text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                      أسبقية مجموعة الهمزة
                    </div>
                    <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                      إذا أُدرجت أ أو إ في مجموعة همزة، تتبع المجموعة وتبقى آ وٱ خاضعتين لتوحيد الألف فقط.
                    </div>
                  </div>
                </label>
              </div>

              {!rules.unifyAlef && (
                <div className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A]">
                  ملاحظة: «توحيد الألفات» معطّل حالياً، لذا تبقى أ وإ مستقلتين عن ا على كل حال.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
