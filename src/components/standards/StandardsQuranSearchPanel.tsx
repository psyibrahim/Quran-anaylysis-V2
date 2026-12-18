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
  StandardsDotlessMatchMode,
  StandardsMatchProvenance,
} from '../../utils/standardsSearchEngine';
import {
  formatLabQuranDisplayText,
  isDotlessCategoriesStandardActive,
  transformQuranTextForDisplay,
} from '../../utils/dotlessDisplay';
import { formatStatValue, formatSurahName } from '../../utils/arabic';
import { HighlightedQuranText } from '../search/HighlightedQuranText';
import { getInlineHighlightClass } from '../../search/highlightSpans';
import { SegmentedControl } from '../ui/SegmentedControl';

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
}

const PAGE_SIZE = 40;

export const StandardsQuranSearchPanel: React.FC<StandardsQuranSearchPanelProps> = ({
  corpus,
  query,
  activeProfile,
  activeStandardLabel,
  activeMushaf,
  hideTashkeel,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [scope, setScope] = useState<LabSearchScope>('none');
  const [dotlessMatchMode, setDotlessMatchMode] =
    useState<StandardsDotlessMatchMode>('reader_dotless');
  const [showDotlessResults, setShowDotlessResults] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const isDotlessActive = isDotlessCategoriesStandardActive(activeProfile);
  const effectiveDotlessMatchMode: StandardsDotlessMatchMode = isDotlessActive
    ? dotlessMatchMode
    : 'category';
  const effectiveRemoveDots = isDotlessActive && showDotlessResults;

  // Reset pagination whenever query, standard, mushaf, scope, or dotless match mode changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    query,
    activeProfile.id,
    activeProfile.hash,
    activeMushaf,
    scope,
    effectiveDotlessMatchMode,
  ]);

  const searchResult = useMemo(() => {
    return searchCorpusWithStandard(corpus, query, activeProfile, {
      boundaryMode: scope === 'whole_word' ? 'whole_word' : undefined,
      dotlessMatchMode: effectiveDotlessMatchMode,
    });
  }, [corpus, query, activeProfile, scope, effectiveDotlessMatchMode]);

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
      data-dotless-match-mode={isDotlessActive ? effectiveDotlessMatchMode : 'none'}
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

            {isDotlessActive && (
              <>
                <div
                  data-testid="standards-dotless-match-mode-control"
                  className="flex flex-wrap items-center gap-2 min-w-0"
                >
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                    نمط المطابقة:
                  </span>
                  <SegmentedControl
                    size="sm"
                    value={dotlessMatchMode}
                    onChange={(val) =>
                      setDotlessMatchMode(val as StandardsDotlessMatchMode)
                    }
                    options={[
                      { value: 'reader_dotless', label: 'رسم القارئ' },
                      { value: 'category', label: 'فئات العد' },
                    ]}
                  />
                </div>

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
              </>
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
            يعمل هذا البحث وفق قواعد معيار العدّ الإحصائي النشط وحده، مستقلاً تماماً عن البحث المركزي.
            {isDotlessActive
              ? effectiveDotlessMatchMode === 'reader_dotless'
                ? ' في وضع «رسم القارئ» تُطابَق الصيغ الثلاث معاً (المنقوطة وفئات العد ورسم القارئ غير المنقوط، بما فيها النون السياقية ٮ/ں) دون تكرار نتائج ودون تغيير حسابات العد الإحصائي.'
                : ' في وضع «فئات العد» يُطبَّق تحويل «بلا تنقيط» المعتمد في المعيار على النص القرآني والاستعلام معاً قبل المطابقة مع إبقاء النون مستقلة وفق قاعدة المعيار، وتُربط النتائج بمواضعها في النص الأصلي.'
              : ' يدعم البحث الجزئي والعبارات المتتابعة (مسافة)، وتحديد نهاية الكلمة (مسافة في آخر الاستعلام)، وفصل عدة استعلامات بعلامة ( / ).'}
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
            {isDotlessActive
              ? effectiveDotlessMatchMode === 'reader_dotless'
                ? 'مثال تحت وضع «رسم القارئ»: البحث عن «ىوڡٮوں» أو «ىوڡنون» أو «يوقنون» يطابق «يُوقِنُونَ» في حفص وورش.'
                : 'مثال تحت وضع «فئات العد»: البحث عن «رٮ» أو «رت» يطابق «رَبِّ»، والبحث عن «ىوڡنون» يطابق «يُوقِنُونَ».'
              : 'مثال: جرّب «رب العلمين» أو «قل / بسم»، ثم بدّل المعيار إلى «معيار بدون تنقيط» لملاحظة تغيّر النتائج فوراً.'}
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
