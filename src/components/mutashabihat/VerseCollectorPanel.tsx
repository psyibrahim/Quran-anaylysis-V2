import React, { useMemo, useState, useRef, useEffect } from 'react';
import { QuranSurahCorpus } from '../../types';
import { MutashabihatGroup } from '../../types/mutashabihat';
import {
  getSharedSearchEngine,
  MatchProvenance,
  QuranReading,
  parseSearchQuery,
  SearchMode,
  OrthographicRulesConfig,
  OrthographicPreset,
  MushafRasmRulesConfig,
} from '../../search';
import { SearchModeControl } from '../search/SearchModeControl';
import { HighlightedQuranText } from '../search/HighlightedQuranText';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatSurahName } from '../../utils/arabic';
import { Search, Plus, Check, BookOpen, PanelRightClose, X } from 'lucide-react';
import { ExportMenu } from '../export/ExportMenu';
import {
  buildMutashabihatCollectorSearchExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
} from '../../export';

interface UnifiedSearchBinding {
  searchMode: SearchMode;
  setSearchMode: (mode: SearchMode) => void;
  orthographicRules: OrthographicRulesConfig;
  presets: OrthographicPreset[];
  activePresetId: string | null;
  isCustomModified: boolean;
  isSettingsOpen: boolean;
  setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  updateRule: <K extends keyof OrthographicRulesConfig>(
    key: K,
    value: OrthographicRulesConfig[K]
  ) => void;
  applyPreset: (preset: OrthographicPreset) => void;
  savePreset: (name: string) => void;
  deletePreset: (id: string) => void;
  resetDefaultRules: () => void;
  mushafRasmRules: MushafRasmRulesConfig;
  isRasmCustomModified: boolean;
  isRasmSettingsOpen: boolean;
  setIsRasmSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  updateMushafRasmRule: <K extends keyof MushafRasmRulesConfig>(
    key: K,
    value: MushafRasmRulesConfig[K]
  ) => void;
  resetDefaultMushafRasmRules: () => void;
}

interface VerseCollectorPanelProps {
  corpus: QuranSurahCorpus[];
  reading: QuranReading;
  activeGroup: MutashabihatGroup;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  unifiedSearch: UnifiedSearchBinding;
  onAddLocation: (surahNumber: number, verseNumber: number) => void;
  onRemoveLocation: (surahNumber: number, verseNumber: number) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onCollapse?: () => void;
  focusNonce?: number;
  mushaf?: ExportMushafMeta;
}

interface GroupedAyahMatch {
  key: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  rawText: string;
  spans: Array<{ start: number; end: number; termIndex: number }>;
}

const PAGE_SIZE = 30;

export const VerseCollectorPanel: React.FC<VerseCollectorPanelProps> = ({
  corpus,
  reading,
  activeGroup,
  searchQuery,
  onSearchQueryChange,
  unifiedSearch,
  onAddLocation,
  onRemoveLocation,
  onOpenInReader,
  onCollapse,
  focusNonce,
  mushaf,
}) => {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);
  const debouncedQuery = useDebouncedValue(searchQuery, 180);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Direct Surah + Ayah picker state
  const [directSurah, setDirectSurah] = useState<number>(2);
  const [directVerse, setDirectVerse] = useState<number>(1);

  useEffect(() => {
    if (focusNonce && focusNonce > 0) {
      searchInputRef.current?.focus();
    }
  }, [focusNonce]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [
    debouncedQuery,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    reading,
  ]);

  // Active group verse keys for O(1) lookup
  const activeVerseKeys = useMemo(() => {
    const set = new Set<string>();
    for (const loc of activeGroup.occurrences) {
      set.add(`${loc.surahNumber}:${loc.verseNumber}`);
    }
    return set;
  }, [activeGroup.occurrences]);

  // Surah name lookup
  const surahNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of corpus) {
      map.set(s.number, s.name);
    }
    return map;
  }, [corpus]);

  const parsedQuery = useMemo(
    () => parseSearchQuery(debouncedQuery, { mode: unifiedSearch.searchMode }),
    [debouncedQuery, unifiedSearch.searchMode]
  );

  // Execute unified Quran search & deduplicate by verse
  const searchResults = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q || parsedQuery.kind === 'empty' || parsedQuery.kind === 'invalid') {
      return { items: [] as GroupedAyahMatch[], totalVerses: 0 };
    }
    const effectiveQuery = debouncedQuery;

    const res = searchEngine.search(effectiveQuery, {
      mode: unifiedSearch.searchMode,
      reading,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });

    const grouped = new Map<string, GroupedAyahMatch>();
    for (const m of res.matches as MatchProvenance[]) {
      const key = `${m.surahNumber}:${m.ayahNumber}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          key,
          surahNumber: m.surahNumber,
          ayahNumber: m.ayahNumber,
          surahName: surahNameMap.get(m.surahNumber) || `سورة ${m.surahNumber}`,
          rawText: m.rawAyahText,
          spans: [],
        };
        grouped.set(key, entry);
      }
      entry.spans.push({
        start: m.rawMatchStart,
        end: m.rawMatchEnd,
        termIndex: m.termIndex,
      });
    }

    const items = Array.from(grouped.values()).sort(
      (a, b) => a.surahNumber - b.surahNumber || a.ayahNumber - b.ayahNumber
    );
    return { items, totalVerses: items.length };
  }, [
    debouncedQuery,
    parsedQuery.kind,
    searchEngine,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    reading,
    surahNameMap,
  ]);

  const displayedResults = useMemo(
    () => searchResults.items.slice(0, visibleLimit),
    [searchResults.items, visibleLimit]
  );

  const collectorExportScopes = useMemo<ExportScopeOption[]>(() => [
    {
      scope: 'filtered',
      label: `جميع النتائج المطابقة (${searchResults.items.length})`,
      count: searchResults.items.length,
      totalAvailableCount: searchResults.items.length,
      description: 'يصدّر كامل الآيات المطابقة للبحث وليس المعروض منها فقط.',
      buildPayload: () =>
        buildMutashabihatCollectorSearchExportPayload({
          items: searchResults.items.map((item) => ({
            surahNumber: item.surahNumber,
            ayahNumber: item.ayahNumber,
            surahName: item.surahName,
            rawText: item.rawText,
            spansCount: item.spans.length,
            inActiveGroup: activeVerseKeys.has(item.key),
          })),
          searchQuery: debouncedQuery,
          searchMode: unifiedSearch.searchMode,
          reading,
          activeGroupTitle: activeGroup.title,
          mushaf,
          scope: 'filtered',
        }),
    },
  ], [
    searchResults.items,
    activeVerseKeys,
    debouncedQuery,
    unifiedSearch.searchMode,
    reading,
    activeGroup.title,
    mushaf,
  ]);

  // Direct picker metadata
  const directSurahObj = useMemo(
    () => corpus.find((s) => s.number === directSurah) || corpus[0],
    [corpus, directSurah]
  );
  const maxDirectVerse = directSurahObj?.ayahs.length || 1;
  const clampedDirectVerse = Math.max(1, Math.min(directVerse, maxDirectVerse));
  const directVerseKey = `${directSurah}:${clampedDirectVerse}`;
  const isDirectAdded = activeVerseKeys.has(directVerseKey);

  const directPreviewText = useMemo(() => {
    const ayah = directSurahObj?.ayahs.find((a) => a.numberInSurah === clampedDirectVerse);
    return ayah ? ayah.textUthmani || ayah.textSimple : '';
  }, [directSurahObj, clampedDirectVerse]);

  return (
    <aside
      aria-label="جامع الآيات بالبحث"
      className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#F1ECE0]/85 dark:bg-[#142825] border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
          <h2 className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
            جامع الآيات بالبحث
          </h2>
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/40 dark:hover:bg-[#1D3531] transition-colors cursor-pointer shrink-0"
            title="طي لوحة الجمع لتوسيع مساحة المقارنة"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
            <span>طي</span>
          </button>
        )}
      </div>

      {/* Search Input & Mode Control */}
      <div className="p-3.5 bg-[#F7F4EA]/75 dark:bg-[#121C1B]/70 border-b border-[#E8E2D6] dark:border-[#23302D] space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8885] dark:text-[#7D8C87] pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="ابحث بلفظ أو عبارة قرآنية لجمع الآيات..."
            className="w-full pr-9 pl-8 py-2 text-xs sm:leading-[var(--text-sm--line-height)] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] dark:placeholder:text-[#7D8C87] focus:outline-none focus:ring-1 focus:ring-[#1A5C5C] dark:focus:ring-[#2B7470]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="مسح البحث"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {debouncedQuery.trim() && parsedQuery.kind === 'invalid' && (
          <p className="text-[11px] font-medium text-[#BE123C] dark:text-[#F43F5E]">
            {parsedQuery.error}
          </p>
        )}

        <SearchModeControl
          compact
          mode={unifiedSearch.searchMode}
          onModeChange={unifiedSearch.setSearchMode}
          rules={unifiedSearch.orthographicRules}
          presets={unifiedSearch.presets}
          activePresetId={unifiedSearch.activePresetId}
          isCustomModified={unifiedSearch.isCustomModified}
          isSettingsOpen={unifiedSearch.isSettingsOpen}
          onToggleSettings={() => unifiedSearch.setIsSettingsOpen((v) => !v)}
          onUpdateRule={unifiedSearch.updateRule}
          onApplyPreset={unifiedSearch.applyPreset}
          onSavePreset={unifiedSearch.savePreset}
          onDeletePreset={unifiedSearch.deletePreset}
          onResetDefaults={unifiedSearch.resetDefaultRules}
          mushafRasmRules={unifiedSearch.mushafRasmRules}
          isRasmCustomModified={unifiedSearch.isRasmCustomModified}
          isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
          onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen((v) => !v)}
          onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
          onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
          onInsertRasmChar={(ch) => onSearchQueryChange(searchQuery + ch)}
        />
      </div>

      {/* Results List */}
      <div className="flex-1 overflow-y-auto max-h-[460px] lg:max-h-[540px] divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
        {!debouncedQuery.trim() ? (
          <div className="m-3.5 p-4 rounded-[6px] bg-[#F1ECE0]/60 dark:bg-[#142825]/65 border border-[#E8E2D6] dark:border-[#23302D] text-center space-y-2">
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              اكتب كلمة أو عبارة قرآنية لعرض الآيات المطابقة، ثم انقر على «أضف» لضمّها مباشرة إلى المقارنة الحالية.
            </p>
            <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
              مثال:{' '}
              <button
                type="button"
                onClick={() => onSearchQueryChange('بغير حق / بغير الحق')}
                className="font-medium text-[#1A5C5C] dark:text-[#C5A16A] underline hover:opacity-80 cursor-pointer"
              >
                بغير حق / بغير الحق
              </button>
            </p>
          </div>
        ) : searchResults.totalVerses === 0 ? (
          <div className="p-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
            لم يُعثر على آيات مطابقة لعبارة البحث.
          </div>
        ) : (
          <>
            <div className="px-3.5 py-2 bg-[#F1ECE0]/85 dark:bg-[#142825] flex items-center justify-between gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
              <span className="tabular-nums truncate">
                {searchResults.totalVerses} آية مطابقة
              </span>
              <ExportMenu
                scopes={collectorExportScopes}
                defaultScope="filtered"
                buttonLabel="تصدير"
                fileName={`mutashabihat_search_${reading}`}
                variant="quiet"
                size="sm"
              />
            </div>

            {displayedResults.map((item) => {
              const isAdded = activeVerseKeys.has(item.key);
              return (
                <div
                  key={item.key}
                  className={`p-3 transition-colors space-y-2 ${
                    isAdded
                      ? 'bg-[#E8F1EF]/65 dark:bg-[#183130]/55'
                      : 'hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs min-w-0">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                        {formatSurahName(item.surahName)}
                      </span>
                      <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                      <span className="text-[#53605E] dark:text-[#B7C1BC] tabular-nums shrink-0">
                        الآية {item.ayahNumber}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenInReader && (
                        <button
                          type="button"
                          onClick={() => onOpenInReader(item.surahNumber, item.ayahNumber)}
                          className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] transition-colors cursor-pointer"
                          title="فتح في المصحف"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {isAdded ? (
                        <button
                          type="button"
                          onClick={() => onRemoveLocation(item.surahNumber, item.ayahNumber)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-bold bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30 dark:border-[#2B7470]/50 hover:bg-rose-500/10 hover:text-[#BE123C] dark:hover:text-[#F43F5E] hover:border-rose-500/30 transition-colors cursor-pointer whitespace-nowrap"
                          title="موجودة في المقارنة — انقر للإزالة"
                        >
                          <Check className="w-3 h-3" />
                          <span>مضافة</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddLocation(item.surahNumber, item.ayahNumber)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] transition-colors cursor-pointer whitespace-nowrap"
                          title="إضافة هذه الآية إلى المقارنة"
                        >
                          <Plus className="w-3 h-3" />
                          <span>أضف</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="font-quran text-base leading-[2] text-[#0F1419] dark:text-[#F4F0E7]" dir="rtl">
                    <HighlightedQuranText text={item.rawText} spans={item.spans} />
                  </p>
                </div>
              );
            })}

            {displayedResults.length < searchResults.items.length && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                  className="px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#142825] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EDE8D8] dark:hover:bg-[#183130] transition-colors cursor-pointer"
                >
                  عرض المزيد ({searchResults.items.length - displayedResults.length} آية متبقية)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Direct Surah + Ayah Quick Picker */}
      <div className="p-3.5 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/85 dark:bg-[#142825] space-y-2">
        <span className="block text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
          إضافة مباشرة بالسورة والآية
        </span>
        <div className="flex items-center gap-1.5">
          <select
            aria-label="اختيار السورة للإضافة المباشرة"
            value={directSurah}
            onChange={(e) => {
              setDirectSurah(Number(e.target.value));
              setDirectVerse(1);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
          >
            {corpus.map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {formatSurahName(s.name)}
              </option>
            ))}
          </select>

          <input
            aria-label="رقم الآية للإضافة المباشرة"
            type="number"
            min={1}
            max={maxDirectVerse}
            value={clampedDirectVerse}
            onChange={(e) => setDirectVerse(Math.max(1, Math.min(maxDirectVerse, Number(e.target.value) || 1)))}
            className="w-16 px-2 py-1.5 rounded-[6px] text-xs font-mono tabular-nums text-center border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
          />

          <button
            type="button"
            onClick={() =>
              isDirectAdded
                ? onRemoveLocation(directSurah, clampedDirectVerse)
                : onAddLocation(directSurah, clampedDirectVerse)
            }
            className={`px-3 py-1.5 rounded-[6px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDirectAdded
                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30'
                : 'bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85]'
            }`}
          >
            {isDirectAdded ? 'إزالة' : '+ أضف'}
          </button>
        </div>

        {directPreviewText && (
          <p className="font-quran text-xs text-[#53605E] dark:text-[#B7C1BC] truncate" dir="rtl">
            {directPreviewText}
          </p>
        )}
      </div>
    </aside>
  );
};
