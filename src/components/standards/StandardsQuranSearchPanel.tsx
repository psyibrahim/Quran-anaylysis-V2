/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Standards-Aware Quran Search Panel (inside Statistical Standards Lab)
 * ---------------------------------------------------------------------
 * Runs strictly via `searchCorpusWithStandard` (`src/utils/standardsSearchEngine.ts`).
 * - Depends ONLY on the active `StatisticalStandardProfile` and active Mushaf corpus.
 * - Completely isolated from Central Search (`src/search/searchEngine.ts`).
 * - Completely isolated from QuranReader display preferences (`dotlessDisplay.ts`).
 */

import React, { useMemo, useState, useEffect } from 'react';
import { ChevronDown, Eye, EyeOff, Info } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { QuranSurahCorpus } from '../../types';
import { StatisticalStandardProfile } from '../../types/statisticalStandards';
import {
  searchCorpusWithStandard,
  StandardsDaggerAlifMode,
  StandardsDotlessMatchMode,
  StandardsMatchProvenance,
  StandardsSearchDotsMode,
  StandardsStandaloneHamzaMode,
} from '../../utils/standardsSearchEngine';
import { BASELINE_STANDARD_PROFILE } from '../../utils/statisticalStandardsEngine';
import {
  formatLabQuranDisplayText,
  isDotlessCategoriesStandardActive,
  transformQuranTextForDisplay,
} from '../../utils/dotlessDisplay';
import { formatStatValue, formatSurahName } from '../../utils/arabic';
import { HighlightedQuranText } from '../search/HighlightedQuranText';
import { getInlineHighlightClass } from '../../search/highlightSpans';
import { SegmentedControl } from '../ui/SegmentedControl';
import { DotlessSearchCheckbox } from '../search/DotlessSearchCheckbox';

type LabSearchScope = 'none' | 'whole_word';

interface GroupedAyahResult {
  key: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  rawAyahText: string;
  matches: StandardsMatchProvenance[];
}

interface StandardsQuranSearchPanelProps {
  corpus: QuranSurahCorpus[];
  query: string;
  activeProfile: StatisticalStandardProfile;
  activeStandardLabel: string;
  activeMushaf: 'kufi' | 'madani';
  hideTashkeel: boolean;
  searchDotsMode?: StandardsSearchDotsMode;
  onSearchDotsModeChange?: (mode: StandardsSearchDotsMode) => void;
  dotlessMatchMode?: StandardsDotlessMatchMode;
  onDotlessMatchModeChange?: (mode: StandardsDotlessMatchMode) => void;
  daggerAlifMode?: StandardsDaggerAlifMode;
  onDaggerAlifModeChange?: (mode: StandardsDaggerAlifMode) => void;
  hideDotsToggle?: boolean;
}

const PAGE_SIZE = 40;

export const StandardsQuranSearchPanel: React.FC<StandardsQuranSearchPanelProps> = ({
  corpus,
  query,
  activeProfile,
  activeStandardLabel,
  activeMushaf,
  hideTashkeel,
  searchDotsMode: controlledSearchDotsMode,
  onSearchDotsModeChange,
  dotlessMatchMode: controlledDotlessMatchMode,
  onDotlessMatchModeChange,
  daggerAlifMode: controlledDaggerAlifMode,
  onDaggerAlifModeChange,
  hideDotsToggle = false,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [scope, setScope] = useState<LabSearchScope>('none');
  const [internalSearchDotsMode, setInternalSearchDotsMode] =
    useState<StandardsSearchDotsMode>('dotted');
  const [internalDotlessMatchMode, setInternalDotlessMatchMode] =
    useState<StandardsDotlessMatchMode>('reader_dotless');
  const [internalDaggerAlifMode, setInternalDaggerAlifMode] =
    useState<StandardsDaggerAlifMode>('as_alif');
  const [showDotlessResults, setShowDotlessResults] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const searchDotsMode = controlledSearchDotsMode ?? internalSearchDotsMode;
  const setSearchDotsMode = (nextMode: StandardsSearchDotsMode) => {
    if (onSearchDotsModeChange) {
      onSearchDotsModeChange(nextMode);
    } else {
      setInternalSearchDotsMode(nextMode);
    }
  };

  const dotlessMatchMode = controlledDotlessMatchMode ?? internalDotlessMatchMode;
  const setDotlessMatchMode = (nextMode: StandardsDotlessMatchMode) => {
    if (onDotlessMatchModeChange) {
      onDotlessMatchModeChange(nextMode);
    } else {
      setInternalDotlessMatchMode(nextMode);
    }
  };

  const daggerAlifMode = controlledDaggerAlifMode ?? internalDaggerAlifMode;
  const setDaggerAlifMode = (nextMode: StandardsDaggerAlifMode) => {
    if (onDaggerAlifModeChange) {
      onDaggerAlifModeChange(nextMode);
    } else {
      setInternalDaggerAlifMode(nextMode);
    }
  };

  const isDotlessActive = isDotlessCategoriesStandardActive(activeProfile);
  const isDotlessSearchChecked = searchDotsMode === 'dotless';
  const showDotlessAdvancedControls = isDotlessActive && isDotlessSearchChecked;
  const effectiveSearchProfile =
    isDotlessActive && !isDotlessSearchChecked
      ? BASELINE_STANDARD_PROFILE
      : activeProfile;
  const effectiveDotlessMatchMode: StandardsDotlessMatchMode = isDotlessSearchChecked
    ? isDotlessActive
      ? dotlessMatchMode
      : 'reader_dotless'
    : 'category';
  const effectiveDaggerAlifMode: StandardsDaggerAlifMode = isDotlessSearchChecked
    ? isDotlessActive
      ? daggerAlifMode
      : 'as_alif'
    : 'ignore';
  const effectiveStandaloneHamzaMode: StandardsStandaloneHamzaMode = isDotlessSearchChecked
    ? 'distinct'
    : 'profile';
  const effectiveRemoveDots = isDotlessActive && showDotlessResults;

  // Reset pagination whenever query, standard, mushaf, scope, or dotless search settings change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    query,
    activeProfile.id,
    activeProfile.hash,
    activeMushaf,
    scope,
    isDotlessSearchChecked,
    effectiveDotlessMatchMode,
    effectiveDaggerAlifMode,
    effectiveStandaloneHamzaMode,
  ]);

  const searchResult = useMemo(() => {
    return searchCorpusWithStandard(corpus, query, effectiveSearchProfile, {
      boundaryMode: scope === 'whole_word' ? 'whole_word' : undefined,
      dotlessMatchMode: effectiveDotlessMatchMode,
      daggerAlifMode: effectiveDaggerAlifMode,
      standaloneHamzaMode: effectiveStandaloneHamzaMode,
      forceDotless: isDotlessSearchChecked,
    });
  }, [
    corpus,
    query,
    effectiveSearchProfile,
    scope,
    effectiveDotlessMatchMode,
    effectiveDaggerAlifMode,
    effectiveStandaloneHamzaMode,
    isDotlessSearchChecked,
  ]);

  const groupedAyahs = useMemo<GroupedAyahResult[]>(() => {
    if (searchResult.matches.length === 0) return [];
    const map = new Map<string, GroupedAyahResult>();
    for (const m of searchResult.matches) {
      const key = `${m.surahNumber}:${m.ayahNumber}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          surahNumber: m.surahNumber,
          surahName: m.surahName,
          ayahNumber: m.ayahNumber,
          rawAyahText: m.rawAyahText,
          matches: [],
        };
        map.set(key, group);
      }
      group.matches.push(m);
    }
    return Array.from(map.values());
  }, [searchResult.matches]);

  const visibleAyahs = useMemo(
    () => groupedAyahs.slice(0, visibleCount),
    [groupedAyahs, visibleCount]
  );

  const mushafLabel = activeMushaf === 'madani' ? 'مصحف ورش (المدني)' : 'مصحف حفص (الكوفي)';
  const hasQuery = searchResult.parsedQuery.kind !== 'empty';
  const isInvalid = searchResult.parsedQuery.kind === 'invalid';
  const hasTrailingSpaceBoundary =
    scope === 'none' &&
    searchResult.parsedQuery.termBoundaryModes?.some((b) => b === 'ends_at_word_boundary');

  return (
    <div
      data-testid="standards-quran-search-panel"
      data-active-profile-id={activeProfile.id}
      data-active-mushaf={activeMushaf}
      data-search-dots-mode={searchDotsMode}
      data-dotless-match-mode={isDotlessSearchChecked ? effectiveDotlessMatchMode : 'none'}
      data-dagger-alif-mode={isDotlessSearchChecked ? effectiveDaggerAlifMode : 'none'}
      data-standalone-hamza-mode={isDotlessSearchChecked ? effectiveStandaloneHamzaMode : 'none'}
      data-dotless-results={effectiveRemoveDots ? 'true' : 'false'}
      className="space-y-3 text-xs min-w-0"
    >
      {/* Controls & Active Standard Provenance Bar */}
      <div
        className={`p-3 rounded-[8px] border flex flex-col gap-2.5 ${
          isDark
            ? 'bg-[#172322] border-[#23302D]'
            : 'bg-[#FBF9F2] border-[#DED8C9]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                نطاق المطابقة:
              </span>
              <SegmentedControl
                size="sm"
                value={scope}
                onChange={(val) => setScope(val as LabSearchScope)}
                options={[
                  { value: 'none', label: 'بحث جزئي' },
                  { value: 'whole_word', label: 'كلمة كاملة' },
                ]}
              />
            </div>

            {!hideDotsToggle && (
              <DotlessSearchCheckbox
                testId="standards-search-dots-mode-control"
                checked={isDotlessSearchChecked}
                onChange={(checked) => setSearchDotsMode(checked ? 'dotless' : 'dotted')}
                compact={true}
              />
            )}

            {showDotlessAdvancedControls && (
              <>
                <div
                  data-testid="standards-dotless-match-mode-control"
                  className="flex flex-wrap items-center gap-2 min-w-0"
                >
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                    نمط النون:
                  </span>
                  <SegmentedControl
                    size="sm"
                    value={dotlessMatchMode}
                    onChange={(val) =>
                      setDotlessMatchMode(val as StandardsDotlessMatchMode)
                    }
                    options={[
                      { value: 'reader_dotless', label: 'رسم القارئ' },
                      { value: 'merged_noon', label: 'دمج شامل' },
                      { value: 'category', label: 'فئات العد' },
                    ]}
                  />
                </div>

                <div
                  data-testid="standards-dagger-alif-control"
                  className="flex flex-wrap items-center gap-2 min-w-0"
                >
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                    الألف الخنجرية:
                  </span>
                  <SegmentedControl
                    size="sm"
                    value={daggerAlifMode}
                    onChange={(val) =>
                      setDaggerAlifMode(val as StandardsDaggerAlifMode)
                    }
                    options={[
                      { value: 'as_alif', label: 'حرف ألف' },
                      { value: 'ignore', label: 'تجاهلها' },
                    ]}
                  />
                </div>
              </>
            )}

            {isDotlessActive && (
              <button
                type="button"
                data-testid="standards-toggle-dotless-results"
                aria-pressed={showDotlessResults}
                onClick={() => setShowDotlessResults((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-[6px] border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5C5C] dark:focus-visible:ring-[#C5A16A] ${
                  showDotlessResults
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                    : isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#B7C1BC] hover:text-[#F4F0E7] hover:bg-[#1B3430]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:bg-[#F1ECE0]'
                }`}
              >
                {showDotlessResults ? (
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>عرض النتائج بلا تنقيط</span>
              </button>
            )}

            {hasTrailingSpaceBoundary && (
              <span className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#79A9A0]">
                (المسافة النهائية مفعّلة: ينتهي بحدّ الكلمة)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
            <span>
              المعيار المرجعي:{' '}
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                {activeStandardLabel}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{mushafLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-start gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
          <Info className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5" />
          <span>
            {isDotlessActive && !isDotlessSearchChecked
              ? 'البحث الآن يطابق الحروف المنقوطة الأصلية بدقة، مع بقاء معيار العدّ الإحصائي النشط «بلا تنقيط» دون أي تغيير.'
              : !isDotlessActive && isDotlessSearchChecked
                ? 'تم تفعيل البحث «بلا تنقيط» فوق قواعد المعيار الإحصائي النشط للبحث فقط، دون تغيير حسابات العدّ الإحصائي.'
                : 'يعمل هذا البحث وفق قواعد معيار العدّ الإحصائي النشط وحده، مستقلاً تماماً عن البحث المركزي.'}
            {isDotlessSearchChecked
              ? effectiveDotlessMatchMode === 'reader_dotless'
                ? ' في وضع «رسم القارئ» تُطابَق النون مع الباء والتاء والثاء أولاً ووسطاً (ٮ) وتنفصل طرفاً ومنفردةً (ں)، وتبقى الهمزة المفردة (ء) مستقلة عن الألف دون تغيير حسابات العد الإحصائي.'
                : effectiveDotlessMatchMode === 'merged_noon'
                  ? ' في وضع «دمج شامل» تُطابَق النون مع الباء والتاء والثاء في جميع المواضع (ٮ) بطول تسلسل ثابت، وتبقى الهمزة المفردة (ء) مستقلة عن الألف دون تغيير حسابات العد الإحصائي.'
                  : ' في وضع «فئات العد» تُطبَّق فئات «بلا تنقيط» مع إبقاء النون مستقلة تماماً عن الباء والتاء والثاء، وتبقى الهمزة المفردة (ء) مستقلة عن الألف.'
              : isDotlessActive
                ? ' يمكنك تفعيل خيار «بلا تنقيط» في أي وقت لمطابقة الرسم غير المنقوط.'
                : ' يدعم البحث الجزئي والعبارات المتتابعة (مسافة)، وتحديد نهاية الكلمة (مسافة في آخر الاستعلام)، وفصل عدة استعلامات بعلامة ( / ).'}
            {isDotlessSearchChecked &&
              (effectiveDaggerAlifMode === 'as_alif'
                ? ' الألف الخنجرية (ٰ) مُحتسَبة كحرف ألف لمنع التطابقات الزائفة مثل «أَسَٰوِرَةٞ» في ورش عند البحث عن «سورة».'
                : ' الألف الخنجرية (ٰ) مُتجاهَلة كعلامة ضبط.')}
          </span>
        </div>

        {/* Transformed Query Preview */}
        {hasQuery && !isInvalid && searchResult.transformedQueryTerms.length > 0 && (
          <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-[#7B8885] dark:text-[#7D8C87]">
                الاستعلام بعد تطبيق المعيار:
              </span>
              {searchResult.transformedQueryTerms.map((term, idx) => (
                <span
                  key={`${term}-${idx}`}
                  data-testid="standards-transformed-query-term"
                  className={`px-2 py-0.5 rounded-[4px] border font-mono font-bold ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#C5A16A]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#1A5C5C]'
                  }`}
                >
                  {term || '—'}
                </span>
              ))}
            </div>

            <div
              data-testid="standards-search-summary"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums"
            >
              <span>
                التطابقات:{' '}
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                  {formatStatValue(searchResult.totalMatches)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                الآيات:{' '}
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                  {formatStatValue(searchResult.uniqueAyahsCount)}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Invalid Query State */}
      {isInvalid && (
        <div
          role="alert"
          className="p-3 rounded-[6px] border border-[#824436]/30 dark:border-[#C48475]/35 bg-[#824436]/10 dark:bg-[#C48475]/15 text-[#824436] dark:text-[#C48475] font-medium"
        >
          {searchResult.parsedQuery.error}
        </div>
      )}

      {/* Empty Query Hint */}
      {!hasQuery && (
        <div
          className={`p-6 rounded-[8px] border text-center space-y-1.5 ${
            isDark
              ? 'bg-[#142825]/50 border-[#23302D] text-[#B7C1BC]'
              : 'bg-[#FAF8F2] border-[#E8E2D6] text-[#53605E]'
          }`}
        >
          <p className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            اكتب كلمة أو عبارة في حقل البحث بالأعلى للبحث وفق «{activeStandardLabel}»
          </p>
          <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
            {isDotlessSearchChecked
              ? effectiveDotlessMatchMode === 'reader_dotless'
                ? 'مثال تحت وضع «رسم القارئ»: البحث عن «سورة» يطابق «قسورة» و«محشورة» و«نشوزهن»، والبحث عن «ىوڡٮوں» يطابق «يُوقِنُونَ» في حفص وورش.'
                : effectiveDotlessMatchMode === 'merged_noon'
                  ? 'مثال تحت وضع «دمج شامل»: البحث عن «رب» يطابق «رب» و«رت» و«رث» و«رن» في جميع المواضع، والبحث عن «سورة» يطابق «قسورة» و«محشورة».'
                  : 'مثال تحت وضع «فئات العد»: البحث عن «سورة» يطابق «قسورة» و«محشورة»، والبحث عن «رٮ» يطابق «رَبِّ» مع إبقاء النون مستقلة.'
              : 'وضع البحث المنقوط مفعّل: البحث عن «سورة» يطابق الكلمات التي تحتوي على «سورة» فقط دون «قسورة» أو «محشورة» أو «نشوزهن»، وتُعطَّل الرموز غير المنقوطة الصريحة مثل «ىوڡٮوں».'}
          </p>
        </div>
      )}

      {/* No Matches State */}
      {hasQuery && !isInvalid && groupedAyahs.length === 0 && (
        <div
          className={`p-6 rounded-[8px] border text-center ${
            isDark
              ? 'bg-[#142825]/50 border-[#23302D] text-[#B7C1BC]'
              : 'bg-[#FAF8F2] border-[#E8E2D6] text-[#53605E]'
          }`}
        >
          لا توجد مواضع مطابقة في {mushafLabel} وفق معيار «{activeStandardLabel}».
        </div>
      )}

      {/* Results List */}
      {visibleAyahs.length > 0 && (
        <div className="space-y-2.5">
          {visibleAyahs.map((ayah) => {
            const displayTransform = transformQuranTextForDisplay(ayah.rawAyahText, {
              removeDots: effectiveRemoveDots,
              stripTashkeel: hideTashkeel,
            });
            const rawSpans = ayah.matches.map((m) => ({
              rawStart: m.rawMatchStart,
              rawEnd: m.rawMatchEnd,
              term: m.term,
              termIndex: m.termIndex,
            }));
            const displaySpans = rawSpans.map(displayTransform.mapSpan);
            const displaySurahName = formatLabQuranDisplayText(
              formatSurahName(ayah.surahName),
              hideTashkeel
            );
            const uniqueSlices: string[] = Array.from(
              new Set<string>(
                displaySpans
                  .map((sp) => displayTransform.text.slice(sp.rawStart, sp.rawEnd))
                  .filter(Boolean)
              )
            );

            return (
              <article
                key={ayah.key}
                data-testid="standards-search-result-ayah"
                data-ayah-key={ayah.key}
                className={`p-3.5 rounded-[8px] border space-y-2 ${
                  isDark
                    ? 'bg-[#172322] border-[#23302D]'
                    : 'bg-[#FBF9F2] border-[#DED8C9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#E8E2D6] dark:border-[#23302D]">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-heading font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                      {displaySurahName}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      ({ayah.surahNumber}:{ayah.ayahNumber})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[#7B8885] dark:text-[#7D8C87]">
                      {ayah.matches.length === 1
                        ? 'موضع واحد:'
                        : `${formatStatValue(ayah.matches.length)} مواضع:`}
                    </span>
                    {uniqueSlices.slice(0, 5).map((slice, idx) => (
                      <span
                        key={`${slice}-${idx}`}
                        data-testid="standards-matched-slice"
                        className={`px-1.5 py-0.5 rounded-[4px] font-quran text-xs border ${
                          isDark
                            ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                            : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                        }`}
                      >
                        {slice}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="font-quran text-lg leading-loose text-[#0F1419] dark:text-[#F4F0E7] select-text">
                  <HighlightedQuranText
                    text={displayTransform.text}
                    spans={displaySpans}
                    getMarkClassName={(seg) =>
                      getInlineHighlightClass(seg.termIndex ?? 0)
                    }
                  />
                </p>
              </article>
            );
          })}

          {visibleAyahs.length < groupedAyahs.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] border text-xs font-bold cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#172322] border-[#33433F] text-[#C5A16A] hover:bg-[#142825]'
                    : 'bg-[#FBF9F2] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#F1ECE0]'
                }`}
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>
                  عرض المزيد ({formatStatValue(groupedAyahs.length - visibleAyahs.length)} آية متبقية)
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
