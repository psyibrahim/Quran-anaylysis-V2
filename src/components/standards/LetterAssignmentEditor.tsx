/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Minimalist Letter & Category Assignment Editor
 * Supports single-letter assignment, search, modified-only filter,
 * on-demand technical details, transitive chain visibility, and multi-select batch actions.
 */

import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import {
  StatisticalCategory,
  StatisticalMappingRule,
  StatisticalStandardProfile,
} from '../../types/statisticalStandards';
import {
  resolveTerminalCategory,
  formatMappingChain,
} from '../../utils/statisticalStandardsEngine';
import { getSharedSearchEngine, parseSearchQuery } from '../../search';
import { formatStatValue } from '../../utils/arabic';
import { ResearchButton } from '../ui/ResearchButton';
import { ALL_LETTERS_ASSIGNMENT_LIST } from './constants';

interface LetterAssignmentEditorProps {
  activeProfile: StatisticalStandardProfile;
  availableCategories: StatisticalCategory[];
  globalStats: Record<string, { totalOccurrences?: number } | undefined>;
  onUpdateRule: (
    sourceGrapheme: string,
    updates: Partial<StatisticalMappingRule>
  ) => void;
  onBatchAssign: (letters: string[], targetCatId: string) => boolean;
  onBatchReset: (letters: string[]) => boolean;
  compact?: boolean;
}

export const LetterAssignmentEditor: React.FC<LetterAssignmentEditorProps> = ({
  activeProfile,
  availableCategories,
  globalStats,
  onUpdateRule,
  onBatchAssign,
  onBatchReset,
  compact = false,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [searchQuery, setSearchQuery] = useState('');
  const [filterModifiedOnly, setFilterModifiedOnly] = useState(false);
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [expandedDetailCode, setExpandedDetailCode] = useState<string | null>(null);

  const modifiedLettersCount = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      return currentCatId !== item.defaultCat;
    }).length;
  }, [activeProfile.mappingRules]);

  const filteredLetters = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      const isModified = currentCatId !== item.defaultCat;

      if (filterModifiedOnly && !isModified) return false;

      if (searchQuery.trim()) {
        const parsed = parseSearchQuery(searchQuery);
        if (parsed.kind === 'invalid') return false;
        const engine = getSharedSearchEngine();
        const matchArabic =
          engine.isTextMatch(item.code, searchQuery, {
            mode: 'orthographic',
          }) ||
          engine.isTextMatch(item.name, searchQuery, {
            mode: 'orthographic',
          });
        if (matchArabic) return true;
        return parsed.terms.some((term) => {
          const t = term.toLowerCase();
          return (
            item.code.includes(term) ||
            item.hex.toLowerCase().includes(t) ||
            currentCatId.toLowerCase().includes(t)
          );
        });
      }
      return true;
    });
  }, [activeProfile.mappingRules, filterModifiedOnly, searchQuery]);

  const invalidSearchMessage = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const parsed = parseSearchQuery(searchQuery);
    return parsed.kind === 'invalid' ? parsed.error : null;
  }, [searchQuery]);

  const toggleSelectLetter = (code: string) => {
    setSelectedLetters((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleBatchAssignSelect = (targetCatId: string) => {
    if (!targetCatId || selectedLetters.length === 0) return;
    const ok = onBatchAssign(selectedLetters, targetCatId);
    if (ok) {
      setSelectedLetters([]);
    }
  };

  const handleBatchResetClick = () => {
    if (selectedLetters.length === 0) return;
    const ok = onBatchReset(selectedLetters);
    if (ok) {
      setSelectedLetters([]);
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Top Controls Row: Search + Modified Filter + Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-[#7B8885]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالحرف أو اسمه..."
              aria-label="ابحث عن حرف أو اسمه"
              className={`w-full min-w-0 pr-8 pl-3 py-1.5 rounded-[6px] border text-xs ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterModifiedOnly((v) => !v)}
            aria-pressed={filterModifiedOnly}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              filterModifiedOnly
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                : isDark
                  ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                  : 'border-[#DED8C9] bg-[#FBF9F2] text-[#53605E] hover:bg-[#F1ECE0]'
            }`}
          >
            {filterModifiedOnly
              ? `المعدّلة فقط (${modifiedLettersCount})`
              : `عرض المعدّلة فقط (${modifiedLettersCount})`}
          </button>
        </div>

        <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] font-mono tabular-nums">
          {filteredLetters.length} من {ALL_LETTERS_ASSIGNMENT_LIST.length} حرفاً
        </span>
      </div>

      {invalidSearchMessage && (
        <p className="text-[11px] font-medium text-[#824436] dark:text-[#C48475]">
          {invalidSearchMessage}
        </p>
      )}

      {/* Batch Action Bar (Visible only when letters are selected) */}
      {selectedLetters.length > 0 && (
        <div className="p-2.5 rounded-[6px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/30 dark:border-[#2B7470]/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              تم تحديد {selectedLetters.length} حرف:
            </span>
            <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              {selectedLetters.join('، ')}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[#53605E] dark:text-[#B7C1BC]">
              إسناد المحدد إلى:
            </span>
            <select
              aria-label="إسناد الحروف المحددة إلى فئة"
              onChange={(e) => handleBatchAssignSelect(e.target.value)}
              value=""
              className={`py-1 px-2 rounded-[6px] border text-xs font-medium cursor-pointer ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            >
              <option value="" disabled>
                اختر الفئة المستهدفة...
              </option>
              {availableCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.symbol} — {cat.label}
                </option>
              ))}
            </select>

            <ResearchButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleBatchResetClick}
            >
              استعادة المحدد
            </ResearchButton>

            <button
              type="button"
              onClick={() => setSelectedLetters([])}
              className="text-xs text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer px-1"
            >
              إلغاء التحديد
            </button>
          </div>
        </div>
      )}

      {/* Clean Minimalist Letter Rows / Grid */}
      {filteredLetters.length === 0 ? (
        <div
          className={`p-5 rounded-[6px] border text-center text-xs ${
            isDark
              ? 'border-[#33433F] bg-[#142825] text-[#B7C1BC]'
              : 'border-[#DED8C9] bg-[#F7F4EA] text-[#53605E]'
          }`}
        >
          لا توجد حروف مطابقة للبحث أو التصفية الحالية.
        </div>
      ) : (
        <div
          className={`grid gap-2 ${
            compact
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {filteredLetters.map((item) => {
            const currentRule = activeProfile.mappingRules[item.code];
            const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
            const isModified = currentCatId !== item.defaultCat;
            const isSelected = selectedLetters.includes(item.code);
            const resolution = resolveTerminalCategory(item.code, activeProfile);
            const isDetailOpen = expandedDetailCode === item.code;
            const letterOccurrences = globalStats[item.code]?.totalOccurrences ?? 0;

            return (
              <div
                key={item.code}
                className={`rounded-[6px] border transition-colors ${
                  isSelected
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                    : isModified
                      ? 'border-[#1A5C5C]/45 dark:border-[#79A9A0]/45 bg-[#E8F1EF]/40 dark:bg-[#183130]/60'
                      : isDark
                        ? 'border-[#23302D] bg-[#142825]/60 hover:border-[#33433F]'
                        : 'border-[#E8E2D6] bg-[#FAF8F2] hover:border-[#DED8C9]'
                }`}
              >
                <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 min-w-0">
                  {/* Selection Checkbox + Glyph + Name */}
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSelectLetter(item.code)}
                      className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
                      title="تحديد الحرف للإجراء الجماعي"
                      aria-label={`تحديد حرف ${item.name}`}
                      aria-pressed={isSelected}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <span className="w-7 text-center text-lg font-bold font-heading leading-none text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                      {item.code}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {item.name}
                        </span>
                        {isModified && (
                          <span className="text-[10px] font-medium text-[#1A5C5C] dark:text-[#79A9A0] shrink-0">
                            · معدّل
                          </span>
                        )}
                      </div>
                      {resolution.isChained && (
                        <span
                          className="block text-[10px] font-medium text-[#8C6B37] dark:text-[#C5A16A] truncate"
                          title={formatMappingChain(resolution.chain, activeProfile)}
                        >
                          متسلسل ← {resolution.terminalCategory?.symbol} ({resolution.terminalCategory?.label})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Target Select + Reset + Details Toggle */}
                  <div className="flex items-center gap-1 flex-wrap min-w-0 max-w-full">
                    <select
                      value={currentCatId}
                      onChange={(e) =>
                        onUpdateRule(item.code, {
                          targetCategoryId: e.target.value,
                        })
                      }
                      aria-label={`إسناد حرف ${item.name}`}
                      className={`py-1 px-2 rounded-[5px] text-xs font-medium border cursor-pointer max-w-full min-w-0 sm:max-w-[140px] ${
                        isModified
                          ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C]/40 dark:border-[#79A9A0]/45 text-[#1A5C5C] dark:text-[#79A9A0]'
                          : isDark
                            ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                            : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      {availableCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.symbol} — {cat.label}
                        </option>
                      ))}
                    </select>

                    {isModified && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRule(item.code, {
                            targetCategoryId: item.defaultCat,
                          })
                        }
                        className="p-1.5 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer"
                        title="استعادة الإسناد الأصلي"
                        aria-label={`استعادة حرف ${item.name}`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {!compact && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDetailCode(isDetailOpen ? null : item.code)
                        }
                        className="p-1.5 rounded-[4px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                        title="عرض تفاصيل الحرف التقنية"
                        aria-label={`تفاصيل حرف ${item.name}`}
                        aria-expanded={isDetailOpen}
                      >
                        {isDetailOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* On-demand Technical Details (Hidden by default) */}
                {!compact && isDetailOpen && (
                  <div className="px-3 py-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span>{item.desc}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.hex}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        التكرار المباشر: {formatStatValue(letterOccurrences)}
                      </span>
                    </div>
                    {resolution.isChained && (
                      <span className="text-[#8C6B37] dark:text-[#C5A16A] font-medium">
                        سلسلة الإسناد: {formatMappingChain(resolution.chain, activeProfile)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
