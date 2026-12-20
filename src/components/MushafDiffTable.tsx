import React, { useState, useMemo } from 'react';
import {
  Table,
  Search,
  BookOpen
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { useTheme } from '../context/ThemeContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { ExportMenu } from './export/ExportMenu';
import {
  buildMushafDiffTableExportPayload,
  type ExportScopeOption,
} from '../export';

export interface MushafDiffTableProps {
  onOpenSurah?: (surahNumber: number) => void;
}

export const MushafDiffTable: React.FC<MushafDiffTableProps> = ({ onOpenSurah }) => {
  const { theme } = useTheme();
  const { kufiDataset, madaniDataset, setSelectedReaderSurah } = useQuranCorpus();

  // C-01: apply the same active statistical standard to both mushafs before comparison
  const { activeProfile } = useStatisticalStandards();
  const kufiEffective = useMemo(
    () => getEffectiveSurahsAndStats(kufiDataset.corpus, kufiDataset.surahs, kufiDataset.letterStats, activeProfile, 'kufi', kufiDataset.macroStats),
    [kufiDataset, activeProfile]
  );
  const madaniEffective = useMemo(
    () => getEffectiveSurahsAndStats(madaniDataset.corpus, madaniDataset.surahs, madaniDataset.letterStats, activeProfile, 'madani', madaniDataset.macroStats),
    [madaniDataset, activeProfile]
  );

  const [tableSearch, setTableSearch] = useState<string>('');
  const debouncedTableSearch = useDebouncedValue(tableSearch, 250);
  const activeTableSearch = tableSearch ? debouncedTableSearch : '';

  // حساب مقارنة السور الـ 114 بين الكوفي والمدني
  const comparisonList = useMemo(() => {
    return kufiEffective.surahs.map((kSurah, idx) => {
      const mSurah = madaniEffective.surahs[idx];
      const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
      const wordDiff = mSurah.totalWords - kSurah.totalWords;
      const charDiff = mSurah.totalChars - kSurah.totalChars;
      const isDifferent = ayahDiff !== 0;

      return {
        number: kSurah.number,
        name: kSurah.name,
        englishName: kSurah.englishName,
        isMeccan: kSurah.isMeccan,
        revelationType: kSurah.revelationType,
        kufi: {
          ayahs: kSurah.totalAyahs,
          words: kSurah.totalWords,
          chars: kSurah.totalChars,
          diversity: kSurah.vocabularyDiversity
        },
        madani: {
          ayahs: mSurah.totalAyahs,
          words: mSurah.totalWords,
          chars: mSurah.totalChars,
          diversity: mSurah.vocabularyDiversity
        },
        diff: {
          ayahs: ayahDiff,
          words: wordDiff,
          chars: charDiff,
          isDifferent
        }
      };
    });
  }, [kufiEffective, madaniEffective]);

  const differingSurahs = useMemo(() => {
    return comparisonList.filter(c => c.diff.isDifferent);
  }, [comparisonList]);

  const tableSearchParsed = useMemo(() => parseSearchQuery(tableSearch), [tableSearch]);

  const filteredSurahs = useMemo(() => {
    if (!activeTableSearch.trim()) return differingSurahs;
    const parsed = parseSearchQuery(activeTableSearch);
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return differingSurahs.filter(c =>
      engine.isTextMatch(c.name, activeTableSearch, { mode: 'orthographic', dotlessSearch: false }) ||
      parsed.terms.some(t => c.number.toString() === t || c.englishName.toLowerCase().includes(t.toLowerCase()))
    );
  }, [differingSurahs, activeTableSearch]);

  const handleSelectSurah = (surahNumber: number) => {
    setSelectedReaderSurah(surahNumber);
    if (onOpenSurah) {
      onOpenSurah(surahNumber);
    }
  };

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const hasSearch = activeTableSearch.trim().length > 0;
    const scopes: ExportScopeOption[] = [
      {
        scope: 'selected',
        label: 'السور المختلفة في الآيات فقط',
        count: differingSurahs.length,
        totalAvailableCount: comparisonList.length,
        description: 'يصدّر فقط السور التي يختلف عدد آياتها بين المصحف الكوفي والمدني مع ملخص الفروق الكلية.',
        buildPayload: () =>
          buildMushafDiffTableExportPayload({
            allSurahsComparison: comparisonList,
            differingSurahs,
            filteredDifferingSurahs: filteredSurahs,
            searchQuery: activeTableSearch,
            scope: 'selected',
            statisticalStandard: exportStandardMeta,
          }),
      },
      {
        scope: 'all',
        label: `جميع السور (${comparisonList.length})`,
        count: comparisonList.length,
        totalAvailableCount: comparisonList.length,
        description: 'يصدّر مقارنة المصحفين لجميع سور القرآن الكريم مع تطبيق المعيار الإحصائي النشط نفسه على المصحفين.',
        buildPayload: () =>
          buildMushafDiffTableExportPayload({
            allSurahsComparison: comparisonList,
            differingSurahs,
            filteredDifferingSurahs: filteredSurahs,
            searchQuery: activeTableSearch,
            scope: 'all',
            statisticalStandard: exportStandardMeta,
          }),
      },
    ];

    if (hasSearch) {
      scopes.unshift({
        scope: 'filtered',
        label: 'السور المختلفة المطابقة للبحث',
        count: filteredSurahs.length,
        totalAvailableCount: comparisonList.length,
        description: `النتائج المطابقة لبحث «${activeTableSearch.trim()}» داخل السور المختلفة.`,
        buildPayload: () =>
          buildMushafDiffTableExportPayload({
            allSurahsComparison: comparisonList,
            differingSurahs,
            filteredDifferingSurahs: filteredSurahs,
            searchQuery: activeTableSearch,
            scope: 'filtered',
            statisticalStandard: exportStandardMeta,
          }),
      });
    }

    return scopes;
  }, [comparisonList, differingSurahs, filteredSurahs, activeTableSearch, exportStandardMeta]);

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      
      {/* رأس الأداة الإحصائي والمعلوماتي */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3 sm:p-4 shadow-xs w-full max-w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 border border-[#1A5C5C]/30 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
              <Table className="w-5 h-5 text-[#B8935F]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  جدول فوارق المصاحف · حصر السور الخمسين المختلفة في عدد الآيات
                </h2>
              </div>
              <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                مقارنة منهجية لرؤوس الآي وفواصلها بين المصحف الكوفي (حفص) والمدني (ورش)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center flex-wrap">
            <div className="flex items-center gap-2 text-xs font-mono">
              {(() => {
                const kufiTotal = comparisonList.reduce((acc, item) => acc + item.kufi.ayahs, 0);
                const madaniTotal = comparisonList.reduce((acc, item) => acc + item.madani.ayahs, 0);
                const diffTotal = madaniTotal - kufiTotal;
                return (
                  <>
                    <span className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold">
                      الكوفي: {kufiTotal.toLocaleString('en-US')}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="text-[#2E7D5A] dark:text-[#52B788] font-bold">
                      المدني: {madaniTotal.toLocaleString('en-US')}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="text-[#A84B4B] font-bold">
                      الفارق الكلي: {diffTotal > 0 ? `+${diffTotal}` : diffTotal} آية
                    </span>
                  </>
                );
              })()}
            </div>
            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
          </div>
        </div>
      </div>

      {/* جدول فهرس السور الخمسين */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3.5 sm:p-5 shadow-xs space-y-4 w-full max-w-full min-w-0">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9]/80 dark:border-[#33433F] pb-3">
          <div>
            <h3 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
              <span>فهرس السور الخمسين (50) التي يختلف فيها عدد الآيات</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                {differingSurahs.length} سورة
              </span>
            </h3>
            <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
              انقر على زر «مقارنة متزامنة» بجانب أي سورة للانتقال فوراً إليها في لوح المقابلة النصية المتزامنة.
            </p>
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-64">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8885]" />
              <input
                type="text"
                placeholder="تصفية السور الخمسين..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full rounded-[6px] pr-8 pl-3 py-1.5 text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:border-[#1A5C5C]"
              />
            </div>
            {tableSearch.trim() && tableSearchParsed.kind === 'invalid' && (
              <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                {tableSearchParsed.error}
              </p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto w-full max-w-full">
          <table className="w-full min-w-[640px] text-right text-xs">
            <thead>
              <tr className="border-b border-[#DED8C9] dark:border-[#33433F] font-bold text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                <th className="py-2.5 px-3">رقم</th>
                <th className="py-2.5 px-3">السورة</th>
                <th className="py-2.5 px-3">النزول</th>
                <th className="py-2.5 px-3 text-center text-[#1A5C5C] dark:text-[#C5A16A]">آيات الكوفي</th>
                <th className="py-2.5 px-3 text-center text-[#2E7D5A] dark:text-[#52B788]">آيات المدني</th>
                <th className="py-2.5 px-3 text-center text-[#B8935F]">الفارق (مدني - كوفي)</th>
                <th className="py-2.5 px-3 text-center">إجراء المقابلة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
              {filteredSurahs.map((item) => (
                <tr 
                  key={item.number} 
                  className="transition-colors hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]"
                >
                  <td className="py-2.5 px-3 font-mono text-[#7B8885]">{item.number}</td>
                  <td className="py-2.5 px-3 font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    {formatSurahName(item.name)}
                  </td>
                  <td className="py-2.5 px-3 text-[#7B8885]">{item.isMeccan ? 'مكية' : 'مدنية'}</td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    {item.kufi.ayahs}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-[#2E7D5A] dark:text-[#52B788]">
                    {item.madani.ayahs}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold">
                    <span className={`px-2 py-0.5 rounded-[4px] border ${
                      item.diff.ayahs > 0 
                        ? 'bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788] border-[#2E7D5A]/30' 
                        : 'bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] border-[#A84B4B]/30'
                    }`}>
                      {item.diff.ayahs > 0 ? `+${item.diff.ayahs}` : item.diff.ayahs}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleSelectSurah(item.number)}
                      className="px-3 py-1 rounded-[5px] text-xs font-bold transition-all cursor-pointer bg-[#1A5C5C]/10 hover:bg-[#1A5C5C] text-[#1A5C5C] hover:text-white border border-[#1A5C5C]/30 flex items-center gap-1 mx-auto"
                      title={`مقارنة ${formatSurahName(item.name)} متزامناً بين المصحفين`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>مقارنة متزامنة ←</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>

    </div>
  );
};
