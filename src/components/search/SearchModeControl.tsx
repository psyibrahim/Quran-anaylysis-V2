import React, { useId, useState } from 'react';
import { BookOpen, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  MushafRasmRulesConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
  SearchMode,
} from '../../search';
import { Modal } from '../overlay/Modal';
import { useOverlayContext } from '../overlay/OverlayContext';
import { OrthographicSettingsPanel } from './OrthographicSettingsPanel';
import { MushafRasmSettingsPanel } from './MushafRasmSettingsPanel';
import {
  getEffectiveHamzaConfig,
  summarizeHamzaConfig,
} from './hamzaPanelHelpers';
import { useSafeStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { DotlessSearchCheckbox } from './DotlessSearchCheckbox';

interface SearchModeControlProps {
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;
  rules: OrthographicRulesConfig;
  presets: OrthographicPreset[];
  activePresetId: string | null;
  isCustomModified?: boolean;
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  onUpdateRule: <K extends keyof OrthographicRulesConfig>(
    key: K,
    value: OrthographicRulesConfig[K]
  ) => void;
  onApplyPreset: (preset: OrthographicPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetDefaults: () => void;
  /** Independent True Mushaf Rasm rules & controls */
  mushafRasmRules?: MushafRasmRulesConfig;
  isRasmCustomModified?: boolean;
  isRasmSettingsOpen?: boolean;
  onToggleRasmSettings?: () => void;
  onUpdateMushafRasmRule?: <K extends keyof MushafRasmRulesConfig>(
    key: K,
    value: MushafRasmRulesConfig[K]
  ) => void;
  onResetMushafRasmDefaults?: () => void;
  /** Optional helper to insert authentic Mushaf Rasm glyphs (e.g. ٱ, \u0670, ے) into active search input */
  onInsertRasmChar?: (ch: string) => void;
  /** Hide the dotless search checkbox when the host renders it directly beside its own search input */
  hideDotlessToggle?: boolean;
  compact?: boolean;
}

const RASM_QUICK_CHARS = [
  { char: '\u0671', label: 'ٱ', title: 'ألف وصل (ٱ)' },
  { char: '\u0670', label: 'ـٰ', title: 'ألف خنجرية (U+0670)' },
  { char: '\u0654', label: 'ـٔ', title: 'همزة فوقية تركيبية (U+0654)' },
  { char: '\u06D2', label: 'ے', title: 'ياء ورش الممالة (U+06D2)' },
];

function summarizeActiveRasmRules(rules: MushafRasmRulesConfig): string {
  const active: string[] = [];
  if (rules.unifyAlef) active.push('الألفات');
  if (rules.unifyHamzaSeats) active.push('كراسي الهمزة');
  if (rules.unifyAlifMaqsuraWithAlef) active.push('الألف المقصورة');
  if (rules.unifyTaaMaftuhaAndMarbuta) active.push('التاء');
  const normSummary = active.length === 0 ? 'الوضع المحافظ (دون تطبيع)' : `مفعّل: ${active.join(' · ')}`;
  const scopeLabel = rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'جزئي داخل الكلمات';
  return `${normSummary} · ${scopeLabel}`;
}

export const SearchModeControl: React.FC<SearchModeControlProps> = ({
  mode,
  onModeChange,
  rules,
  presets,
  activePresetId,
  isCustomModified = false,
  isSettingsOpen,
  onToggleSettings,
  onUpdateRule,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onResetDefaults,
  mushafRasmRules = DEFAULT_MUSHAF_RASM_RULES,
  isRasmCustomModified = false,
  isRasmSettingsOpen,
  onToggleRasmSettings,
  onUpdateMushafRasmRule,
  onResetMushafRasmDefaults,
  onInsertRasmChar,
  hideDotlessToggle = false,
  compact = false,
}) => {
  const [localRasmOpen, setLocalRasmOpen] = useState(false);
  const resolvedRasmOpen = isRasmSettingsOpen ?? localRasmOpen;
  const handleToggleRasm = onToggleRasmSettings ?? (() => setLocalRasmOpen(v => !v));

  const settingsModalId = useId();
  const rasmSettingsModalId = useId();
  const standards = useSafeStatisticalStandards();
  const showSearchDotsToggle = !hideDotlessToggle && Boolean(standards);
  const isDotlessSearchActive = standards?.dotlessSearchPrefs.searchDotsMode === 'dotless';
  const { activeOverlays } = useOverlayContext();
  const hasUnderlyingOverlay = activeOverlays.some(
    entry =>
      entry.id !== settingsModalId &&
      entry.id !== rasmSettingsModalId &&
      (entry.type === 'modal' || entry.type === 'drawer')
  );
  const isOrthographicModalOpen = mode === 'orthographic' && isSettingsOpen;
  const isRasmModalOpen = mode === 'mushaf_rasm' && resolvedRasmOpen && Boolean(onUpdateMushafRasmRule);
  const handleCloseOrthographicSettings = () => {
    if (isSettingsOpen) {
      onToggleSettings();
    }
  };
  const handleCloseRasmSettings = () => {
    if (resolvedRasmOpen) {
      handleToggleRasm();
    }
  };

  const activePresetName = presets.find(p => p.id === activePresetId)?.name;
  const activeHamzaSummary = summarizeHamzaConfig(getEffectiveHamzaConfig(rules), {
    compact: true,
  });
  const rasmSummary = summarizeActiveRasmRules(mushafRasmRules);
  const effectiveRasmQuickChars = isDotlessSearchActive
    ? RASM_QUICK_CHARS.filter((item) => item.char !== '\u0670' && item.char !== '\u0654')
    : RASM_QUICK_CHARS;
  const activeScopeLabel =
    mode === 'orthographic'
      ? rules.matchScope === 'whole_word'
        ? 'كلمة كاملة'
        : 'جزئي داخل الكلمات'
      : mushafRasmRules.matchScope === 'whole_word'
        ? 'كلمة كاملة'
        : 'جزئي داخل الكلمات';

  return (
    <div dir="rtl" className="space-y-2 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* User-controlled Dotless Search Checkbox on the right edge (visible under all standards) */}
          {showSearchDotsToggle && standards && (
            <DotlessSearchCheckbox
              testId="search-dots-mode-control"
              checked={standards.dotlessSearchPrefs.searchDotsMode === 'dotless'}
              onChange={(checked) =>
                standards.setSearchDotsMode(checked ? 'dotless' : 'dotted')
              }
              compact={compact}
            />
          )}

          {/* Strict Two-Mode Segmented Switcher */}
          <div className="inline-flex p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B]">
            <button
              type="button"
              onClick={() => onModeChange('orthographic')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] font-sans-arabic font-bold transition-colors cursor-pointer ${
                compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
              } ${
                mode === 'orthographic'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-2xs'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>البحث الإملائي</span>
            </button>

            <button
              type="button"
              onClick={() => onModeChange('mushaf_rasm')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] font-sans-arabic font-bold transition-colors cursor-pointer ${
                compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
              } ${
                mode === 'mushaf_rasm'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-2xs'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>رسم المصحف الحقيقي</span>
            </button>
          </div>
        </div>

        {/* Mode-specific Contextual Controls */}
        {mode === 'orthographic' ? (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              data-testid="search-mode-ortho-summary"
              className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] leading-snug"
            >
              {isDotlessSearchActive
                ? `بحث بلا تنقيط مفعّل · ${activeScopeLabel} (تُتجاوز قواعد الإملاء والتشكيل)`
                : (
                  <>
                    {activePresetName ? `المعيار: ${activePresetName}` : 'معيار مخصص'}
                    {' · '}
                    {activeHamzaSummary.shortLabel}
                    {' · '}
                    {rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'جزئي داخل الكلمات'}
                  </>
                )}
            </span>
            <button
              type="button"
              data-testid="open-orthographic-settings-btn"
              aria-haspopup="dialog"
              aria-expanded={isOrthographicModalOpen}
              onClick={onToggleSettings}
              title={
                isDotlessSearchActive
                  ? 'تُتجاوز قواعد الإملاء حاليًا أثناء تفعيل البحث بلا تنقيط (يُحتفظ بها عند العودة للبحث المنقوط)'
                  : 'تعديل إعدادات الإملاء'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[11px] font-bold font-sans-arabic transition-colors cursor-pointer ${
                isOrthographicModalOpen
                  ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                  : isDotlessSearchActive
                    ? 'bg-[#FBF9F2]/60 dark:bg-[#172322]/60 border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#7B8885] dark:text-[#7F8E8A] opacity-75 hover:opacity-100'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>إعدادات الإملاء</span>
              {isCustomModified && !isDotlessSearchActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F] dark:bg-[#C5A16A]" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              data-testid="search-mode-rasm-summary"
              className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] leading-snug"
            >
              {isDotlessSearchActive
                ? `بحث بلا تنقيط مفعّل · ${activeScopeLabel} (تُتجاوز قواعد رسم المصحف)`
                : rasmSummary}
            </span>
            {onUpdateMushafRasmRule && (
              <button
                type="button"
                data-testid="open-rasm-settings-btn"
                aria-haspopup="dialog"
                aria-expanded={isRasmModalOpen}
                onClick={handleToggleRasm}
                title={
                  isDotlessSearchActive
                    ? 'تُتجاوز قواعد رسم المصحف حاليًا أثناء تفعيل البحث بلا تنقيط (يُحتفظ بها عند العودة للبحث المنقوط)'
                    : 'تعديل إعدادات رسم المصحف'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[11px] font-bold font-sans-arabic transition-colors cursor-pointer ${
                  isRasmModalOpen
                    ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                    : isDotlessSearchActive
                      ? 'bg-[#FBF9F2]/60 dark:bg-[#172322]/60 border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#7B8885] dark:text-[#7F8E8A] opacity-75 hover:opacity-100'
                      : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>إعدادات رسم المصحف</span>
                {isRasmCustomModified && !isDotlessSearchActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F] dark:bg-[#C5A16A]" />
                )}
              </button>
            )}
            {onInsertRasmChar && (
              <div className="inline-flex items-center gap-1">
                {effectiveRasmQuickChars.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => onInsertRasmChar(item.char)}
                    title={`إدراج ${item.title}`}
                    className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-[#0F1419] dark:text-[#F4F0E7] font-quran text-sm cursor-pointer transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Standalone Popup Modal for Orthographic Settings */}
      <Modal
        id={settingsModalId}
        isOpen={isOrthographicModalOpen}
        onClose={handleCloseOrthographicSettings}
        isNested={hasUnderlyingOverlay}
        closeOnBackdropClick={true}
        closeOnEscape={true}
        ariaLabel="إعدادات الإملاء"
        maxWidth="4xl"
        className="!bg-[var(--ortho-bg-primary)] !border-[var(--color-border)] !text-[var(--ortho-text-primary)]"
      >
        <OrthographicSettingsPanel
          rules={rules}
          presets={presets}
          activePresetId={activePresetId}
          onUpdateRule={onUpdateRule}
          onApplyPreset={onApplyPreset}
          onSavePreset={onSavePreset}
          onDeletePreset={onDeletePreset}
          onResetDefaults={onResetDefaults}
          onClose={handleCloseOrthographicSettings}
        />
      </Modal>

      {/* Standalone Popup Modal for True Mushaf Rasm Settings (Visual Parity with Orthographic Settings) */}
      <Modal
        id={rasmSettingsModalId}
        isOpen={isRasmModalOpen}
        onClose={handleCloseRasmSettings}
        isNested={hasUnderlyingOverlay}
        closeOnBackdropClick={true}
        closeOnEscape={true}
        ariaLabel="إعدادات رسم المصحف"
        maxWidth="4xl"
        className="!bg-[var(--ortho-bg-primary)] !border-[var(--color-border)] !text-[var(--ortho-text-primary)]"
      >
        {onUpdateMushafRasmRule && (
          <MushafRasmSettingsPanel
            rules={mushafRasmRules}
            onUpdateRule={onUpdateMushafRasmRule}
            onResetDefaults={onResetMushafRasmDefaults ?? (() => {})}
            onClose={handleCloseRasmSettings}
          />
        )}
      </Modal>
    </div>
  );
};
