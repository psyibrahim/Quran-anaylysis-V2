import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  Download,
  Printer,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { QuranSurahCorpus, IndependentMushafDataset } from '../types';
import { formatSurahName } from '../utils/arabic';
import {
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';
import {
  analyzeSurahDivergence,
  DiffCategory,
  DifferenceUnit,
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
  VerificationStatus,
} from '../utils/mushafVerseDiff';
import { exportMushafDiffsToCSV, printFormattedReport, DiffExportRow } from '../utils/exportData';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { Modal } from './overlay/Modal';

export interface GlobalDiffItem {
  id: string;
  surahNumber: number;
  surahName: string;
  kufiAyahNumber: number;
  madaniAyahNumbers: number[];
  type: 'lexical' | 'reading' | 'shifted' | 'split' | 'merged';
  typeLabel: string;
  primaryCategory?: DiffCategory;
  secondaryTags?: DiffCategory[];
  verificationStatus?: VerificationStatus;
  sourceRef?: string;
  kufiSnippet: string;
  madaniSnippet: string;
  kufiFullText: string;
  madaniFullText: string;
  explanation: string;
}

export interface MushafGlobalDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  kufiCorpus?: QuranSurahCorpus[];
  madaniCorpus?: QuranSurahCorpus[];
  kufiDataset?: IndependentMushafDataset;
  madaniDataset?: IndependentMushafDataset;
  cachedDiffs?: GlobalDiffItem[] | null;
  onDiffsComputed?: (diffs: GlobalDiffItem[]) => void;
  onSelectSurahAndAyah?: (surahNum: number, ayahNum: number) => void;
  onJumpToSurahAyah?: (surahNum: number, ayahNum: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
}

export interface GlobalDiffSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export function filterGlobalDiffItems(
  allGlobalDiffs: GlobalDiffItem[],
  filters: {
    selectedType: string;
    selectedVerificationFilter: VerificationStatus | 'all';
    selectedSurahFilter: number | 'all';
    searchQuery: string;
    searchOptions: GlobalDiffSearchOptions;
  }
): GlobalDiffItem[] {
  const {
    selectedType,
    selectedVerificationFilter,
    selectedSurahFilter,
    searchQuery,
    searchOptions,
  } = filters;
  const q = searchQuery.trim();
  const effectiveQ = searchOptions.mode === 'mushaf_rasm' ? searchQuery : q;
  const activeParsed = q ? parseSearchQuery(effectiveQ, { mode: searchOptions.mode }) : null;
  if (activeParsed && activeParsed.kind === 'invalid') return [];

  const engine = q ? getSharedSearchEngine() : null;

  return allGlobalDiffs.filter(item => {
    if (selectedType !== 'all' && item.type !== selectedType) {
      return false;
    }
    if (
      selectedVerificationFilter !== 'all' &&
      item.verificationStatus !== selectedVerificationFilter
    ) {
      return false;
    }
    if (selectedSurahFilter !== 'all' && item.surahNumber !== selectedSurahFilter) {
      return false;
    }
    if (q && activeParsed && engine) {
      const inKufi =
        engine.isTextMatch(item.kufiFullText, effectiveQ, searchOptions) ||
        engine.isTextMatch(item.kufiSnippet, effectiveQ, searchOptions);
      const inMadani =
        engine.isTextMatch(item.madaniFullText, effectiveQ, searchOptions) ||
        engine.isTextMatch(item.madaniSnippet, effectiveQ, searchOptions);
      const inSurah =
        engine.isTextMatch(item.surahName, effectiveQ, searchOptions) ||
        activeParsed.terms.some(t => item.surahNumber.toString() === t);
      const inExp = engine.isTextMatch(item.explanation, effectiveQ, searchOptions);
      return inKufi || inMadani || inSurah || inExp;
    }
    return true;
  });
}

const PRIMARY_PRIORITY: Record<DiffCategory, number> = {
  canonical_qiraah: 100,
  lexical_variant: 90,
  insertion_omission: 85,
  rasm_orthography: 75,
  diacritic_diff: 65,
  verse_boundary: 50,
  encoding_convention: 30,
  waqf_and_mushaf_symbols: 20,
  identical: 0,
};

export function computeAllGlobalDiffs(
  actualKufiCorpus: QuranSurahCorpus[],
  actualMadaniCorpus: QuranSurahCorpus[]
): GlobalDiffItem[] {
  if (!actualKufiCorpus || !actualMadaniCorpus || actualKufiCorpus.length === 0) return [];

  const results: GlobalDiffItem[] = [];

  actualKufiCorpus.forEach(kSurah => {
    const mSurah = actualMadaniCorpus.find(s => s.number === kSurah.number);
    if (!mSurah) return;

    const analysis = analyzeSurahDivergence(kSurah.number, kSurah.ayahs, mSurah.ayahs);

    // 1. Process Ayah shift discrepancies (split, merged)
    analysis.kufiShiftMap.forEach((info, ayahNum) => {
      if (info.type === 'split') {
        const kAyah = kSurah.ayahs[ayahNum - 1];
        const mTexts = info.mappedNumbers
          .map(n => mSurah.ayahs[n - 1]?.textUthmani || '')
          .join(' ۞ ');
        results.push({
          id: `split-${kSurah.number}-${ayahNum}`,
          surahNumber: kSurah.number,
          surahName: kSurah.name,
          kufiAyahNumber: ayahNum,
          madaniAyahNumbers: info.mappedNumbers,
          type: 'split',
          typeLabel: 'انقسام فاصلة (آية كوفية تقابل آيتين مدنيتين)',
          primaryCategory: 'verse_boundary',
          verificationStatus: 'verified',
          kufiSnippet: kAyah?.textUthmani || '',
          madaniSnippet: mTexts,
          kufiFullText: kAyah?.textUthmani || '',
          madaniFullText: mTexts,
          explanation: `الآية الكوفية رقم ${ayahNum} قُسمت في مصحف المدينة إلى الآيات (${info.mappedNumbers.join('، ')})`,
        });
      } else if (info.type === 'merged') {
        const kAyah = kSurah.ayahs[ayahNum - 1];
        const mText = mSurah.ayahs[info.mappedNumbers[0] - 1]?.textUthmani || '';
        results.push({
          id: `merged-${kSurah.number}-${ayahNum}`,
          surahNumber: kSurah.number,
          surahName: kSurah.name,
          kufiAyahNumber: ayahNum,
          madaniAyahNumbers: info.mappedNumbers,
          type: 'merged',
          typeLabel: 'دمج فواصل (جمع آيات في آية مدنية واحدة)',
          primaryCategory: 'verse_boundary',
          verificationStatus: 'verified',
          kufiSnippet: kAyah?.textUthmani || '',
          madaniSnippet: mText,
          kufiFullText: kAyah?.textUthmani || '',
          madaniFullText: mText,
          explanation: `الآية الكوفية رقم ${ayahNum} مدمجة ضمن الآية المدنية رقم ${info.mappedNumbers.join('، ')}`,
        });
      }
    });

    // 2. Group unique substantive V2 DifferenceUnits by Kufi Ayah (no encoding/waqf noise, no double counting)
    const unitsByAyah = new Map<number, DifferenceUnit[]>();
    const seenIds = new Set<string>();
    for (const unit of analysis.v2Analysis.differenceUnits) {
      if (seenIds.has(unit.unitId)) continue;
      seenIds.add(unit.unitId);
      if (unit.facets.isPerformanceOnly) continue;
      if (unit.verificationStatus === 'non_substantive') continue;
      if (unit.primaryCategory === 'verse_boundary') continue;

      const list = unitsByAyah.get(unit.kufiAyahNumber) || [];
      list.push(unit);
      unitsByAyah.set(unit.kufiAyahNumber, list);
    }

    const sortedAyahNums = Array.from(unitsByAyah.keys()).sort((a, b) => a - b);
    for (const ayahNum of sortedAyahNums) {
      const units = unitsByAyah.get(ayahNum)!;
      const kAyah = kSurah.ayahs[ayahNum - 1];
      const shift = analysis.kufiShiftMap.get(ayahNum);
      const mAyahNums = shift?.mappedNumbers || [ayahNum];
      const mTexts = mAyahNums
        .map(n => mSurah.ayahs[n - 1]?.textUthmani || '')
        .filter(Boolean)
        .join(' ');

      const hasLexOrInsertion = units.some(
        u => u.primaryCategory === 'lexical_variant' || u.primaryCategory === 'insertion_omission'
      );

      let dominant = units[0];
      for (const u of units) {
        if (PRIMARY_PRIORITY[u.primaryCategory] > PRIMARY_PRIORITY[dominant.primaryCategory]) {
          dominant = u;
        }
      }

      const allSecondary = Array.from(
        new Set(units.flatMap(u => u.secondaryTags))
      );
      const dominantStatus: VerificationStatus = dominant.verificationStatus;

      const kSnippet = units.map(u => u.kufiText || '—').join(' | ');
      const mSnippet = units.map(u => u.madaniText || '—').join(' | ');
      const refs = units
        .map(u => u.verificationMeta.sourceRef)
        .filter((r): r is string => Boolean(r));

      results.push({
        id: `word-${kSurah.number}-${ayahNum}`,
        surahNumber: kSurah.number,
        surahName: kSurah.name,
        kufiAyahNumber: ayahNum,
        madaniAyahNumbers: mAyahNums,
        type: hasLexOrInsertion ? 'lexical' : 'reading',
        typeLabel: getCategoryVisualMeta(dominant.primaryCategory, dominantStatus).labelAr,
        primaryCategory: dominant.primaryCategory,
        secondaryTags: allSecondary,
        verificationStatus: dominantStatus,
        sourceRef: refs.length > 0 ? Array.from(new Set(refs)).join(' ؛ ') : undefined,
        kufiSnippet: kSnippet,
        madaniSnippet: mSnippet || mTexts.slice(0, 80),
        kufiFullText: kAyah?.textUthmani || '',
        madaniFullText: mTexts,
        explanation:
          units
            .map(u => u.verificationMeta.explanationAr)
            .filter(Boolean)
            .join(' ؛ ') || 'اختلاف في اللفظ والرسم القرآني',
      });
    }
  });

  return results;
}

export const MushafGlobalDiffModal: React.FC<MushafGlobalDiffModalProps> = ({
  isOpen,
  onClose,
  kufiCorpus,
  madaniCorpus,
  kufiDataset,
  madaniDataset,
  cachedDiffs,
  onDiffsComputed,
  onSelectSurahAndAyah,
  onJumpToSurahAyah,
  unifiedSearch: externalUnifiedSearch,
}) => {
  const actualKufiCorpus = kufiCorpus || kufiDataset?.corpus || [];
  const actualMadaniCorpus = madaniCorpus || madaniDataset?.corpus || [];
  const handleSelect = onSelectSurahAndAyah || onJumpToSurahAyah || (() => {});
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 280);
  const activeSearchQuery = searchQuery ? debouncedSearchQuery : '';
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedVerificationFilter, setSelectedVerificationFilter] = useState<
    VerificationStatus | 'all'
  >('all');
  const [selectedSurahFilter, setSelectedSurahFilter] = useState<number | 'all'>('all');

  const [allGlobalDiffs, setAllGlobalDiffs] = useState<GlobalDiffItem[]>(cachedDiffs || []);
  const [isComputing, setIsComputing] = useState<boolean>(
    !cachedDiffs || cachedDiffs.length === 0
  );
  const [computedSurahCount, setComputedSurahCount] = useState<number>(0);
  const [visibleCount, setVisibleCount] = useState<number>(50);

  useEffect(() => {
    if (cachedDiffs && cachedDiffs.length > 0) {
      setAllGlobalDiffs(cachedDiffs);
      setIsComputing(false);
      return;
    }

    if (!isOpen || actualKufiCorpus.length === 0) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let rafId: number | null = null;
    const accumulated: GlobalDiffItem[] = [];
    let index = 0;

    setIsComputing(true);
    setComputedSurahCount(0);

    const processChunk = () => {
      if (cancelled) return;
      const chunkStart = performance.now();
      while (index < actualKufiCorpus.length) {
        const kSurah = actualKufiCorpus[index];
        const mSurah = actualMadaniCorpus.find(s => s.number === kSurah.number);
        if (mSurah) {
          accumulated.push(...computeAllGlobalDiffs([kSurah], [mSurah]));
        }
        index += 1;
        if (performance.now() - chunkStart >= 14) {
          break;
        }
      }

      if (cancelled) return;
      setComputedSurahCount(index);

      if (index < actualKufiCorpus.length) {
        timerId = setTimeout(processChunk, 0);
      } else {
        setAllGlobalDiffs(accumulated);
        setIsComputing(false);
        onDiffsComputed?.(accumulated);
      }
    };

    rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      timerId = setTimeout(processChunk, 0);
    });

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isOpen, cachedDiffs, actualKufiCorpus, actualMadaniCorpus, onDiffsComputed]);

  useEffect(() => {
    setVisibleCount(50);
  }, [isOpen, activeSearchQuery, selectedType, selectedVerificationFilter, selectedSurahFilter]);

  const searchParsed = useMemo(
    () => parseSearchQuery(searchQuery, { mode: unifiedSearch.searchMode }),
    [searchQuery, unifiedSearch.searchMode]
  );

  const activeSearchOptions = useMemo<GlobalDiffSearchOptions>(
    () => ({
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    }),
    [
      unifiedSearch.searchMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const filteredItems = useMemo(() => {
    if (isComputing) return [];
    return filterGlobalDiffItems(allGlobalDiffs, {
      selectedType,
      selectedVerificationFilter,
      selectedSurahFilter,
      searchQuery: activeSearchQuery,
      searchOptions: activeSearchOptions,
    });
  }, [
    allGlobalDiffs,
    selectedType,
    selectedVerificationFilter,
    selectedSurahFilter,
    activeSearchQuery,
    activeSearchOptions,
    isComputing,
  ]);

  if (!isOpen) return null;

  const handleExportCSV = () => {
    const exportRows: DiffExportRow[] = filteredItems.map(item => ({
      surahNumber: item.surahNumber,
      surahName: item.surahName,
      ayahNumber: item.kufiAyahNumber,
      diffType: item.typeLabel,
      kufiText: item.kufiSnippet || item.kufiFullText,
      madaniText: item.madaniSnippet || item.madaniFullText,
      details: item.explanation,
    }));
    exportMushafDiffsToCSV(
      exportRows,
      `Mushaf_Global_Differences_${filteredItems.length}_records.csv`
    );
  };

  const handlePrintReport = () => {
    const tableRowsHtml = filteredItems
      .slice(0, 300)
      .map(
        (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${formatSurahName(item.surahName)}</strong> (آية ${item.kufiAyahNumber})</td>
        <td><span class="badge" style="background:#DCE9E5;color:#164B4B;">${item.typeLabel}</span></td>
        <td class="font-quran-hafs" style="color:#121C1B;">${item.kufiSnippet || item.kufiFullText}</td>
        <td class="font-quran-warsh" style="color:#047857;">${item.madaniSnippet || item.madaniFullText}</td>
        <td style="font-size:11px;color:#53605E;">${item.explanation}</td>
      </tr>
    `
      )
      .join('');

    const htmlContent = `
      <div style="margin-bottom:15px;padding:10px;background:#F8F6EF;border-radius:8px;border:1px solid #E2DDCF;font-size:13px;">
        <strong>ملخص البحث والاستخراج:</strong>
        تم العثور على <strong>${filteredItems.length}</strong> موضع اختلاف بين مصحف الكوفة (حفص) ومصحف المدينة (ورش) عبر القرآن الكريم.
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:40px;">#</th>
            <th style="width:140px;">السورة والآية</th>
            <th style="width:150px;">نوع الاختلاف</th>
            <th>مصحف الكوفة (حفص)</th>
            <th>مصحف المدينة (ورش)</th>
            <th style="width:180px;">البيان والإيضاح</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
      ${
        filteredItems.length > 300
          ? '<p style="margin-top:10px;color:#b91c1c;font-size:11px;">* تم عرض أول 300 موضع لضمان جودة وتناسق ملف الطباعة.</p>'
          : ''
      }
    `;

    printFormattedReport(
      'معجم فروق المصاحف الشامل (حفص عن عاصم - ورش عن نافع)',
      `إجمالي النتائج: ${filteredItems.length} موضع في القرآن الكريم`,
      htmlContent
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="6xl"
      ariaLabel="معجم البحث الشامل في فروق الفرش والرسم والفواصل"
    >
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-[8px] flex items-center justify-center border shadow-xs ${
              isLight
                ? 'bg-[#F0EDE1] border-[#DED8C9] text-[#1A5C5C]'
                : 'bg-[#163330] border-[#33433F] text-[#2B7470]'
            }`}
          >
            <Search className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-black flex items-center gap-2">
              <span>معجم البحث الشامل في فروق الفرش والرسم والفواصل</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${
                  isLight
                    ? 'bg-[#F0EDE1] text-[#1A5C5C] border border-[#DED8C9]'
                    : 'bg-[#163330] text-[#2B7470] border border-[#33433F]'
                }`}
              >
                {isComputing ? 'جاري التحليل...' : `${filteredItems.length} موضع`}
              </span>
            </h3>
            <p className={`text-xs ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'} mt-0.5`}>
              استعراض وبحث فوري لمواضع اختلاف القراءات والرسم وزحزحة الآي بين حفص وورش عبر الـ 114 سورة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            disabled={isComputing || filteredItems.length === 0}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
              isLight
                ? 'bg-[#FBF9F2] hover:bg-[#F0EDE1] border-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] hover:bg-[#1C423E] border-[#33433F] text-[#C5A16A]'
            }`}
            title="تصدير النتائج إلى ملف Excel / CSV"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>تصدير Excel</span>
          </button>

          <button
            onClick={handlePrintReport}
            disabled={isComputing || filteredItems.length === 0}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
              isLight
                ? 'bg-[#FBF9F2] hover:bg-[#F0EDE1] border-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] hover:bg-[#1C423E] border-[#33433F] text-[#C5A16A]'
            }`}
            title="طباعة منسقة أو حفظ كـ PDF"
          >
            <Printer className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#2B7470]" />
            <span>طباعة / PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className={`p-2 rounded-[8px] transition-all cursor-pointer ${
              isLight
                ? 'hover:bg-[#F0EDE1] text-[#53605E]'
                : 'hover:bg-[#163330] text-[#B7C1BC]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div
        className={`p-3 sm:p-4 border-b flex flex-col gap-2.5 ${
          isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}
      >
        <div className="flex flex-col lg:flex-row gap-3 items-center justify-between w-full">
        <div className="flex flex-col gap-1 w-full lg:w-72">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8885]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ابحث بكلمة أو جزء آية (مثل: سارعوا، ملك، ووصى)..."
              className={`w-full pr-9 pl-3 py-2 text-xs font-bold rounded-[8px] border transition-all ${
                isLight
                  ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C] shadow-2xs'
                  : 'bg-[#163330] border-[#33433F] text-[#C5A16A] placeholder-[#7B8885] focus:border-[#2B7470]'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {searchQuery.trim() && searchParsed.kind === 'invalid' && (
            <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
              {searchParsed.error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div
            className={`flex flex-wrap items-center gap-1 p-1 rounded-[8px] border text-xs font-bold ${
              isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs'
                : 'bg-[#121C1B] border-[#33433F]'
            }`}
          >
            <button
              onClick={() => setSelectedType('all')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedType === 'all'
                  ? 'bg-[#1A5C5C] text-[#F7F4EA] font-black'
                  : isLight
                  ? 'text-[#53605E] hover:bg-[#F0EDE1]'
                  : 'text-[#B7C1BC] hover:text-[#C5A16A]'
              }`}
            >
              الكل
            </button>
            <button
              onClick={() => setSelectedType('lexical')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedType === 'lexical'
                  ? 'bg-[#A84B4B] text-white font-black'
                  : isLight
                  ? 'text-[#53605E] hover:bg-[#F0EDE1]'
                  : 'text-[#B7C1BC] hover:text-[#C5A16A]'
              }`}
            >
              ألفاظ وحذف/زيادة
            </button>
            <button
              onClick={() => setSelectedType('reading')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedType === 'reading'
                  ? 'bg-[#9A7234] text-white font-black'
                  : isLight
                  ? 'text-[#53605E] hover:bg-[#F0EDE1]'
                  : 'text-[#B7C1BC] hover:text-[#C5A16A]'
              }`}
            >
              قراءات ورسم وضبط
            </button>
            <button
              onClick={() => setSelectedType('split')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedType === 'split'
                  ? 'bg-[#1A5C5C] text-white font-bold'
                  : isLight
                  ? 'text-[#53605E] hover:bg-[#F0EDE1]'
                  : 'text-[#B7C1BC] hover:text-[#C5A16A]'
              }`}
            >
              انقسام فواصل
            </button>
            <button
              onClick={() => setSelectedType('merged')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                selectedType === 'merged'
                  ? 'bg-[#2E6F7E] text-white font-black'
                  : isLight
                  ? 'text-[#53605E] hover:bg-[#F0EDE1]'
                  : 'text-[#B7C1BC] hover:text-[#C5A16A]'
              }`}
            >
              دمج فواصل
            </button>
          </div>

          <select
            value={selectedVerificationFilter}
            onChange={e =>
              setSelectedVerificationFilter(e.target.value as VerificationStatus | 'all')
            }
            className={`text-xs font-bold px-2.5 py-1.5 rounded-[8px] border ${
              isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] border-[#33433F] text-[#C5A16A]'
            }`}
          >
            <option value="all">كل حالات التوثيق</option>
            <option value="verified">موثق علمياً</option>
            <option value="candidate">مرشح للمراجعة</option>
            <option value="unresolved">غير محسوم</option>
          </select>

          <select
            value={selectedSurahFilter}
            onChange={e =>
              setSelectedSurahFilter(
                e.target.value === 'all' ? 'all' : Number(e.target.value)
              )
            }
            className={`text-xs font-bold px-2.5 py-1.5 rounded-[8px] border ${
              isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] border-[#33433F] text-[#C5A16A]'
            }`}
          >
            <option value="all">جميع السور (114)</option>
            {actualKufiCorpus.map(s => (
              <option key={s.number} value={s.number}>
                {s.number}. {formatSurahName(s.name)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowSearchOptions(v => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              showSearchOptions
                ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                : isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]/50'
                : 'bg-[#163330] border-[#33433F] text-[#B7C1BC] hover:border-[#2B7470]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>خيارات البحث</span>
          </button>
        </div>
        </div>

        {showSearchOptions && (
          <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 w-full">
            <SearchModeControl
              compact
              mode={unifiedSearch.searchMode}
              onModeChange={unifiedSearch.setSearchMode}
              rules={unifiedSearch.orthographicRules}
              presets={unifiedSearch.presets}
              activePresetId={unifiedSearch.activePresetId}
              isCustomModified={unifiedSearch.isCustomModified}
              isSettingsOpen={unifiedSearch.isSettingsOpen}
              onToggleSettings={() => unifiedSearch.setIsSettingsOpen(v => !v)}
              onUpdateRule={unifiedSearch.updateRule}
              onApplyPreset={unifiedSearch.applyPreset}
              onSavePreset={unifiedSearch.savePreset}
              onDeletePreset={unifiedSearch.deletePreset}
              onResetDefaults={unifiedSearch.resetDefaultRules}
              mushafRasmRules={unifiedSearch.mushafRasmRules}
              isRasmCustomModified={unifiedSearch.isRasmCustomModified}
              isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
              onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(v => !v)}
              onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
              onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
              onInsertRasmChar={ch => setSearchQuery(prev => prev + ch)}
            />
          </div>
        )}
      </div>

      {/* Results List */}
      <div
        className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3"
        onScroll={e => {
          const el = e.currentTarget;
          if (
            visibleCount < filteredItems.length &&
            el.scrollHeight - el.scrollTop - el.clientHeight < 300
          ) {
            setVisibleCount(prev => Math.min(filteredItems.length, prev + 50));
          }
        }}
      >
        {isComputing ? (
          <div className="py-24 text-center space-y-3">
            <div className="w-9 h-9 border-3 border-[#1A5C5C] dark:border-[#C5A16A] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
              جاري فهرسة وتحليل مواضع الاختلاف بين المصحفين ({computedSurahCount} / {actualKufiCorpus.length} سورة)...
            </p>
            <p className="text-xs text-[#7B8885] dark:text-[#8B9B96]">
              تُجرى هذه العملية مرة واحدة فقط وتُحفظ محلياً داخل جلسة المقارنة
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center">
            <Search className="w-12 h-12 mx-auto text-ink-400 opacity-40 mb-3" />
            <p className="text-base font-bold text-ink-500">
              لا توجد نتائج تطابق معايير البحث الحالية.
            </p>
            <p className="text-xs text-ink-400 mt-1">
              جرب تغيير كلمة البحث أو فلاتر نوع الاختلاف والسورة.
            </p>
          </div>
        ) : (
          filteredItems.slice(0, visibleCount).map(item => {
            const catMeta = item.primaryCategory
              ? getCategoryVisualMeta(
                  item.primaryCategory,
                  item.verificationStatus ?? 'verified'
                )
              : null;

            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-[8px] border transition-all hover:shadow-md ${
                  isLight
                    ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]'
                    : 'bg-[#121C1B] border-[#33433F] hover:border-[#2B7470]'
                }`}
              >
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 pb-2 border-b ${
                    isLight ? 'border-[#E8E2D6]' : 'border-[#1C423E]'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-extrabold ${
                        isLight
                          ? 'bg-[#F0EDE1] text-[#0F1419] border border-[#DED8C9]'
                          : 'bg-[#163330] text-[#C5A16A] border border-[#33433F]'
                      }`}
                    >
                      {formatSurahName(item.surahName)} ({item.surahNumber})
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold ${
                        isLight
                          ? 'bg-[#EBF5F3] text-[#1A5C5C] border border-[#C5DDD8]'
                          : 'bg-[#163330] text-[#2B7470] border border-[#33433F]'
                      }`}
                    >
                      آية {item.kufiAyahNumber} (حفص) ⟵{' '}
                      {item.madaniAyahNumbers.length > 0
                        ? `آية ${item.madaniAyahNumbers.join(', ')} (ورش)`
                        : 'غير معدودة بالمدني'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {catMeta ? (
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded-md ${catMeta.chipClass}`}
                      >
                        {item.typeLabel}
                      </span>
                    ) : (
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-100 text-amber-950">
                        {item.typeLabel}
                      </span>
                    )}

                    {item.verificationStatus && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]">
                        {getVerificationStatusLabelAr(item.verificationStatus)}
                      </span>
                    )}

                    <button
                      onClick={() => {
                        handleSelect(item.surahNumber, item.kufiAyahNumber);
                        onClose();
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black transition-all ${
                        isLight
                          ? 'bg-[#1A5C5C] hover:bg-[#134747] text-white shadow-xs'
                          : 'bg-[#2B7470] hover:bg-[#358A85] text-white'
                      }`}
                      title="انتقال فوري لهذه الآية في شاشة المقارنة"
                    >
                      <span>انتقال</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Texts Comparison Side by Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 my-2.5">
                  <div
                    className={`p-2.5 rounded-lg border ${
                      isLight
                        ? 'bg-teal-50/70 border-teal-200'
                        : 'bg-teal-950/30 border-teal-900/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-teal-800 dark:text-teal-300 mb-1 flex items-center justify-between">
                      <span>مصحف الكوفة (رواية حفص عن عاصم):</span>
                      <span className="font-mono">آية {item.kufiAyahNumber}</span>
                    </div>
                    <p className="font-quran-hafs text-lg leading-relaxed text-right font-bold text-ink-950 dark:text-ink-100">
                      {item.kufiFullText}
                    </p>
                  </div>

                  <div
                    className={`p-2.5 rounded-lg border ${
                      isLight
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-emerald-950/30 border-emerald-900/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 mb-1 flex items-center justify-between">
                      <span>مصحف المدينة (رواية ورش عن نافع):</span>
                      <span className="font-mono">
                        {item.madaniAyahNumbers.length > 0
                          ? `آية ${item.madaniAyahNumbers.join(', ')}`
                          : '—'}
                      </span>
                    </div>
                    <p className="font-quran-warsh text-lg leading-relaxed text-right font-bold text-ink-950 dark:text-ink-100">
                      {item.madaniFullText || 'لا تُعدّ آية مستقلة في المصحف المدني'}
                    </p>
                  </div>
                </div>

                {/* Explanation & Scholarly Ref */}
                {item.explanation && (
                  <div
                    className={`text-xs px-2.5 py-1.5 rounded-lg border space-y-0.5 ${
                      isLight
                        ? 'bg-[#F7F2E8] border-[#DED8C9] text-[#33433F]'
                        : 'bg-[#121C1B] border-[#33433F] text-ink-300'
                    }`}
                  >
                    <div>
                      <strong>الملاحظة العلمية:</strong> {item.explanation}
                    </div>
                    {item.sourceRef && (
                      <div className="text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                        <strong>المرجع:</strong> {item.sourceRef}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        {!isComputing && visibleCount < filteredItems.length && (
          <div className="pt-2 pb-1 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount(prev => Math.min(filteredItems.length, prev + 100))}
              className={`px-4 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-[#FBF9F2] hover:bg-[#F0EDE1] border-[#DED8C9] text-[#1A5C5C]'
                  : 'bg-[#163330] hover:bg-[#1C423E] border-[#33433F] text-[#C5A16A]'
              }`}
            >
              عرض المزيد ({filteredItems.length - visibleCount} موضعاً متبقياً)
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        className={`p-3 sm:p-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
          isLight
            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
            : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC]'
        }`}
      >
        <div>
          عرض{' '}
          <strong className="font-mono text-[#1A5C5C] dark:text-[#2B7470]">
            {filteredItems.length}
          </strong>{' '}
          من إجمالي مواضع الاختلاف في القرآن الكريم.
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className={`sm:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] border-[#33433F] text-[#C5A16A]'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>تصدير Excel</span>
          </button>
          <button
            onClick={onClose}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              isLight
                ? 'bg-[#E8E2D6] hover:bg-[#DED8C9] text-[#0F1419]'
                : 'bg-[#163330] hover:bg-[#1C423E] text-[#C5A16A]'
            }`}
          >
            إغلاق
          </button>
        </div>
      </div>
    </Modal>
  );
};
