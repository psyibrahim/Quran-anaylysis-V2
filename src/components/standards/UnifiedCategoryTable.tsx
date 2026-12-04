/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Category Results & Letter Assignment Table (Level 1)
 * Merges statistical categories, live letter assignments (single & batch),
 * and Quran-wide frequencies/percentages into one synchronized table
 * powered directly by StatisticalStandardsContext + effectiveResult.
 */

import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Square,
  RotateCcw,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import {
  StatisticalCategory,
  StatisticalMappingRule,
  StatisticalStandardProfile,
} from '../../types/statisticalStandards';
import {
  getTerminalCategories,
  resolveTerminalCategory,
  getBuiltInProfiles,
} from '../../utils/statisticalStandardsEngine';
import { getSharedSearchEngine, parseSearchQuery } from '../../search';
import { formatStatValue } from '../../utils/arabic';
import { ResearchButton } from '../ui/ResearchButton';
import { ALL_LETTERS_ASSIGNMENT_LIST, LetterAssignmentItem } from './constants';

export type UnifiedSortMode = 'count_desc' | 'count_asc' | 'alphabetical';

interface ChainStepNode {
  id: string;
  symbol: string;
  label: string;
  role: 'origin' | 'direct' | 'intermediate' | 'terminal';
}

interface AssignedLetterEntry {
  item: LetterAssignmentItem;
  currentCatId: string;
  resetTargetCatId: string;
  isModified: boolean;
  isChained: boolean;
  chain: string[];
  chainNodes: ChainStepNode[];
  terminalSymbol: string;
  terminalLabel: string;
}

interface UnifiedCategoryRow {
  category: StatisticalCategory;
  count: number;
  percentage: number;
  assignedLetters: AssignedLetterEntry[];
}

interface UnifiedCategoryTableProps {
  activeProfile: StatisticalStandardProfile;
  availableCategories: StatisticalCategory[];
  globalStats: Record<
    string,
    { totalOccurrences?: number; percentage?: number; name?: string } | undefined
  >;
  totalQuranUnits: number;
  searchQuery: string;
  sortMode: UnifiedSortMode;
  filterModifiedOnly: boolean;
  onUpdateRule: (
    sourceGrapheme: string,
    updates: Partial<StatisticalMappingRule>
  ) => void;
  onBatchAssign: (letters: string[], targetCatId: string) => boolean;
  onBatchReset: (letters: string[]) => boolean;
}

export const UnifiedCategoryTable: React.FC<UnifiedCategoryTableProps> = ({
  activeProfile,
  availableCategories,
  globalStats,
  totalQuranUnits,
  searchQuery,
  sortMode,
  filterModifiedOnly,
  onUpdateRule,
  onBatchAssign,
  onBatchReset,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);

  const terminalCategories = useMemo(
    () => getTerminalCategories(activeProfile),
    [activeProfile]
  );

  const builtInOriginProfile = useMemo(() => {
    if (!activeProfile.isBuiltIn) return null;
    return getBuiltInProfiles().find((b) => b.id === activeProfile.id) || null;
  }, [activeProfile.isBuiltIn, activeProfile.id]);

  const categoryLookup = useMemo(() => {
    const lookup = new Map<string, StatisticalCategory>();
    for (const cat of activeProfile.categories || []) {
      lookup.set(cat.id, cat);
    }
    for (const cat of availableCategories) {
      if (!lookup.has(cat.id)) {
        lookup.set(cat.id, cat);
      }
    }
    return lookup;
  }, [activeProfile.categories, availableCategories]);

  // Map every assignable letter to its resolved terminal category directly from engine
  const lettersByTerminalCat = useMemo(() => {
    const map = new Map<string, AssignedLetterEntry[]>();

    for (const item of ALL_LETTERS_ASSIGNMENT_LIST) {
      const rule = activeProfile.mappingRules[item.code];
      if (rule?.action === 'exclude') continue;

      const resolution = resolveTerminalCategory(item.code, activeProfile);
      const terminalCatId = resolution.terminalCategoryId;
      if (!terminalCatId) continue;

      const currentCatId = rule?.targetCategoryId || item.defaultCat;
      const resetTargetCatId = builtInOriginProfile
        ? builtInOriginProfile.mappingRules[item.code]?.targetCategoryId ||
          item.defaultCat
        : item.defaultCat;
      const isModified = currentCatId !== resetTargetCatId;

      const rawChain =
        resolution.chain && resolution.chain.length > 0
          ? resolution.chain
          : [item.code, terminalCatId];
      const lastIdx = rawChain.length - 1;
      const chainNodes: ChainStepNode[] = rawChain.map((nodeId, idx) => {
        if (idx === 0) {
          return {
            id: nodeId,
            symbol: item.code,
            label: item.name,
            role: 'origin',
          };
        }
        const cat =
          categoryLookup.get(nodeId) ||
          (idx === lastIdx ? resolution.terminalCategory : undefined);
        const role: ChainStepNode['role'] =
          idx === lastIdx
            ? 'terminal'
            : idx === 1
              ? 'direct'
              : 'intermediate';
        return {
          id: nodeId,
          symbol: cat?.symbol || nodeId,
          label: cat?.label || nodeId,
          role,
        };
      });

      const entry: AssignedLetterEntry = {
        item,
        currentCatId,
        resetTargetCatId,
        isModified,
        isChained: resolution.isChained,
        chain: rawChain,
        chainNodes,
        terminalSymbol: resolution.terminalCategory?.symbol || terminalCatId,
        terminalLabel: resolution.terminalCategory?.label || terminalCatId,
      };

      const bucket = map.get(terminalCatId);
      if (bucket) {
        bucket.push(entry);
      } else {
        map.set(terminalCatId, [entry]);
      }
    }

    return map;
  }, [activeProfile, builtInOriginProfile, categoryLookup]);

  const invalidSearchMessage = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const parsed = parseSearchQuery(searchQuery);
    return parsed.kind === 'invalid' ? parsed.error : null;
  }, [searchQuery]);

  const rows = useMemo(() => {
    const built: UnifiedCategoryRow[] = terminalCategories.map((category) => {
      const stat = globalStats[category.symbol];
      const count = Number(stat?.totalOccurrences || 0);
      const percentage =
        stat?.percentage !== undefined
          ? Number(stat.percentage)
          : totalQuranUnits > 0
            ? (count / totalQuranUnits) * 100
            : 0;

      return {
        category,
        count,
        percentage,
        assignedLetters: lettersByTerminalCat.get(category.id) || [],
      };
    });

    const filtered = built.filter((row) => {
      if (
        filterModifiedOnly &&
        !row.assignedLetters.some((entry) => entry.isModified)
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const parsed = parseSearchQuery(searchQuery);
        if (parsed.kind === 'invalid') return false;
        const engine = getSharedSearchEngine();

        const matchesCategory =
          engine.isTextMatch(row.category.symbol, searchQuery, {
            mode: 'orthographic',
          }) ||
          engine.isTextMatch(row.category.label, searchQuery, {
            mode: 'orthographic',
          }) ||
          parsed.terms.some(
            (t) =>
              row.category.symbol.includes(t) ||
              row.category.label.includes(t) ||
              row.category.id.toLowerCase().includes(t.toLowerCase())
          );

        if (matchesCategory) return true;

        return row.assignedLetters.some(
          ({ item }) =>
            engine.isTextMatch(item.code, searchQuery, {
              mode: 'orthographic',
            }) ||
            engine.isTextMatch(item.name, searchQuery, {
              mode: 'orthographic',
            }) ||
            parsed.terms.some(
              (t) => item.code.includes(t) || item.name.includes(t)
            )
        );
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'count_asc') return a.count - b.count;
      if (sortMode === 'alphabetical') {
        return (a.category.orderIndex ?? 999) - (b.category.orderIndex ?? 999);
      }
      return b.count - a.count;
    });
  }, [
    terminalCategories,
    globalStats,
    totalQuranUnits,
    lettersByTerminalCat,
    filterModifiedOnly,
    searchQuery,
    sortMode,
  ]);

  const maxCategoryCount = useMemo(
    () => rows.reduce((max, r) => (r.count > max ? r.count : max), 0),
    [rows]
  );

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
    <div className="space-y-2.5 text-xs">
      {invalidSearchMessage && (
        <p className="text-xs font-medium text-[#824436] dark:text-[#C48475]">
          {invalidSearchMessage}
        </p>
      )}

      {/* Batch Action Bar (appears only when 1+ letters are selected) */}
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
            <select
              aria-label="إسناد الحروف المحددة إلى فئة"
              onChange={(e) => handleBatchAssignSelect(e.target.value)}
              value=""
              className={`py-1.5 px-2.5 rounded-[6px] border text-xs font-medium cursor-pointer ${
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

      {/* Unified Category + Assignment Workspace (no inner scrollbars, wraps cleanly up to 220% zoom) */}
      {rows.length === 0 ? (
        <div
          className={`p-6 rounded-[6px] border text-center text-xs ${
            isDark
              ? 'border-[#23302D] bg-[#142825]/60 text-[#B7C1BC]'
              : 'border-[#E8E2D6] bg-[#FAF8F2] text-[#53605E]'
          }`}
        >
          لا توجد فئات أو حروف مطابقة للبحث الحالي.
        </div>
      ) : (
        <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden min-w-0">
          {/* Desktop Column Header */}
          <div className="hidden md:grid md:grid-cols-[2.25rem_minmax(92px,0.85fr)_minmax(0,2.2fr)_minmax(118px,0.9fr)] gap-2.5 lg:gap-3 px-3 sm:px-3.5 py-2.5 bg-[#F1ECE0] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
            <span>#</span>
            <span>الفئة</span>
            <span>الحروف المسندة وتعديل الإسناد</span>
            <span>التكرار والنسبة</span>
          </div>

          <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
            {rows.map((row, idx) => {
              const barWidth =
                maxCategoryCount > 0
                  ? Math.max(3, Math.round((row.count / maxCategoryCount) * 100))
                  : 0;
              const hasModified = row.assignedLetters.some((l) => l.isModified);

              return (
                <div
                  key={row.category.id}
                  data-category-row={row.category.id}
                  className={`px-3 sm:px-3.5 py-2.5 grid grid-cols-1 md:grid-cols-[2.25rem_minmax(92px,0.85fr)_minmax(0,2.2fr)_minmax(118px,0.9fr)] gap-2.5 lg:gap-3 items-start transition-colors min-w-0 ${
                    hasModified
                      ? 'bg-[#E8F1EF]/35 dark:bg-[#183130]/45'
                      : isDark
                        ? 'bg-[#172322] hover:bg-[#142825]/70'
                        : 'bg-[#FBF9F2] hover:bg-[#F7F4EA]'
                  }`}
                >
                  {/* Rank (Desktop) */}
                  <div className="hidden md:block pt-1 font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87] min-w-0">
                    {idx + 1}
                  </div>

                  {/* Category Identity + Compact Mobile Metrics */}
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="md:hidden font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                        {idx + 1}.
                      </span>
                      <span className="min-w-9 px-0.5 text-center text-2xl font-bold font-heading leading-none text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                        {row.category.symbol}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {row.category.label}
                        </div>
                        <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                          {row.assignedLetters.length > 0
                            ? `${row.assignedLetters.length} ${
                                row.assignedLetters.length === 1
                                  ? 'حرف'
                                  : row.assignedLetters.length === 2
                                    ? 'حرفان'
                                    : 'حروف'
                              }`
                            : row.category.id === 'laam_alif'
                              ? 'وحدة مركبة'
                              : 'فئة إحصائية'}
                        </div>
                      </div>
                    </div>

                    {/* Mobile / 220%-Zoom Metrics */}
                    <div className="md:hidden text-left shrink-0">
                      <div className="font-mono tabular-nums text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {formatStatValue(row.count)}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        {row.percentage.toFixed(2)}%
                      </div>
                    </div>
                  </div>

                  {/* Assigned Letters & Direct Reassignment Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {row.assignedLetters.length === 0 ? (
                      <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] py-1">
                        {row.category.id === 'laam_alif'
                          ? 'تُحسب تلقائياً من تتابع (ل + ا) داخل الكلمة'
                          : 'لا توجد حروف فرعية مسندة هنا'}
                      </span>
                    ) : (
                      row.assignedLetters.map(
                        ({
                          item,
                          currentCatId,
                          resetTargetCatId,
                          isModified,
                          isChained,
                          chainNodes,
                          terminalLabel,
                        }) => {
                          const isSelected = selectedLetters.includes(item.code);
                          const showChain = isModified || isChained;
                          const chainAriaText = chainNodes
                            .map((n) => `${n.symbol} (${n.label})`)
                            .join(' ← ');

                          return (
                            <div
                              key={item.code}
                              className={`max-w-full flex flex-col gap-1.5 px-2 py-1.5 rounded-[6px] border text-xs transition-colors ${
                                isSelected
                                  ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF] dark:bg-[#183130]'
                                  : showChain
                                    ? 'border-[#1A5C5C]/45 dark:border-[#79A9A0]/45 bg-[#E8F1EF]/65 dark:bg-[#183130]/75'
                                    : isDark
                                      ? 'border-[#23302D] bg-[#142825]/70'
                                      : 'border-[#E8E2D6] bg-[#FFFFFF]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleSelectLetter(item.code)}
                                  className="p-0.5 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
                                  title="تحديد الحرف للإجراء الجماعي"
                                  aria-label={`تحديد حرف ${item.name}`}
                                  aria-pressed={isSelected}
                                >
                                  {isSelected ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <span className="font-heading font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                                  {item.code}
                                </span>
                                <span className="text-[11px] font-medium text-[#0F1419] dark:text-[#F4F0E7]">
                                  {item.name}
                                </span>

                                <select
                                  value={currentCatId}
                                  onChange={(e) =>
                                    onUpdateRule(item.code, {
                                      targetCategoryId: e.target.value,
                                    })
                                  }
                                  aria-label={`إسناد حرف ${item.name}`}
                                  className={`py-0.5 px-1.5 rounded-[5px] text-[11px] font-medium border cursor-pointer max-w-full min-w-0 ${
                                    isDark
                                      ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                                      : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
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
                                        targetCategoryId: resetTargetCatId,
                                      })
                                    }
                                    className="p-0.5 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer"
                                    title="استعادة الإسناد الافتراضي"
                                    aria-label={`استعادة حرف ${item.name}`}
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {showChain && (
                                <div
                                  data-assignment-chain={item.code}
                                  aria-label={`سلسلة الإسناد: ${chainAriaText} — الفئة النهائية: ${terminalLabel}`}
                                  className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-[#DED8C9]/70 dark:border-[#2E4542]/70"
                                >
                                  {chainNodes.map((node, nodeIdx) => {
                                    const roleBadgeClass =
                                      node.role === 'origin'
                                        ? isDark
                                          ? 'border-[#33433F] bg-[#121C1B] text-[#F4F0E7] font-bold'
                                          : 'border-[#DED8C9] bg-[#FAF8F2] text-[#0F1419] font-bold'
                                        : node.role === 'terminal'
                                          ? isDark
                                            ? 'border-[#C5A16A]/60 bg-[#C5A16A]/15 text-[#C5A16A] font-bold'
                                            : 'border-[#1A5C5C]/50 bg-[#1A5C5C]/10 text-[#1A5C5C] font-bold'
                                          : node.role === 'direct'
                                            ? isDark
                                              ? 'border-[#33433F] bg-[#142825] text-[#B7C1BC]'
                                              : 'border-[#DED8C9] bg-[#F1ECE0]/80 text-[#53605E]'
                                            : isDark
                                              ? 'border-dashed border-[#C5A16A]/45 bg-transparent text-[#B7C1BC]'
                                              : 'border-dashed border-[#B8935F]/55 bg-transparent text-[#53605E]';

                                    const roleHint =
                                      node.role === 'origin'
                                        ? 'الأصل'
                                        : node.role === 'direct'
                                          ? 'مباشر'
                                          : node.role === 'intermediate'
                                            ? 'وسيط'
                                            : 'النهائية';

                                    const nodeTitle =
                                      node.role === 'origin'
                                        ? `الحرف الأصلي: ${node.symbol} (${node.label})`
                                        : node.role === 'direct'
                                          ? `الإسناد المباشر: ${node.symbol} (${node.label})`
                                          : node.role === 'intermediate'
                                            ? `إحالة وسيطة: ${node.symbol} (${node.label})`
                                            : `الفئة النهائية المستقبِلة للعدّ: ${node.symbol} (${node.label})`;

                                    return (
                                      <React.Fragment key={`${node.id}-${nodeIdx}`}>
                                        {nodeIdx > 0 && (
                                          <span
                                            aria-hidden="true"
                                            className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] select-none"
                                          >
                                            ←
                                          </span>
                                        )}
                                        <span
                                          data-chain-role={node.role}
                                          title={nodeTitle}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border text-[11px] leading-tight shrink-0 ${roleBadgeClass}`}
                                        >
                                          <span className="font-heading text-xs leading-none">
                                            {node.symbol}
                                          </span>
                                          <span className="text-[9.5px] font-normal opacity-85">
                                            {node.role === 'terminal'
                                              ? 'الفئة النهائية'
                                              : roleHint}
                                          </span>
                                        </span>
                                      </React.Fragment>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        }
                      )
                    )}
                  </div>

                  {/* Desktop Frequency + Percentage */}
                  <div className="hidden md:block space-y-1 pt-0.5 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <strong className="font-mono tabular-nums text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                        {formatStatValue(row.count)}
                      </strong>
                      <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        {row.percentage.toFixed(2)}%
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[#E8E2D6] dark:bg-[#23302D] overflow-hidden">
                      <div
                        className="h-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Conservation Summary Footer */}
          <div className="px-3.5 py-2.5 bg-[#F1ECE0]/70 dark:bg-[#121C1B] border-t border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              الإجمالي في المصحف ({rows.length} فئة معروضة)
            </span>
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                {formatStatValue(totalQuranUnits)} وحدة
              </strong>
              <span className="text-[#53605E] dark:text-[#B7C1BC]">100%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
