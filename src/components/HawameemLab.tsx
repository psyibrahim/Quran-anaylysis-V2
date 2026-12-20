import React, { useMemo } from 'react';
import { SurahData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive, getTerminalCategories } from '../utils/statisticalStandardsEngine';
import {
  computeHawameemReport
} from '../utils/hawameemData';
import { HawameemHeatmap } from './HawameemHeatmap';
import { HawameemCharts } from './HawameemCharts';
import { HawameemMatrix } from './HawameemMatrix';
import { HawameemOpenings } from './HawameemOpenings';
import { ExportMenu } from './export/ExportMenu';
import {
  buildHawameemExportPayload,
  type ExportScopeOption,
} from '../export';
import { ARABIC_LETTERS } from '../utils/arabic';

interface HawameemLabProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah?: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  onCompareWith?: (surahNumber: number) => void;
  view?: HawameemSubTab;
}

export type HawameemSubTab = 'heatmap' | 'charts' | 'matrix' | 'openings';

const HawameemLabComponent: React.FC<HawameemLabProps> = ({
  surahs,
  letterStats,
  onSelectSurah,
  onOpenInReader,
  onCompareWith,
  view = 'heatmap'
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeMushaf, activeMeta } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const useAnalyticalWords = isAnalyticalSplitActive(activeProfile);

  const activeSubTab: HawameemSubTab = (view as HawameemSubTab) || 'heatmap';

  const activeLetters = useMemo(() => {
    if (letterStats?.letters && letterStats.letters.length > 0) {
      return letterStats.letters;
    }
    const terminalCats = getTerminalCategories(activeProfile);
    return terminalCats.length > 0 ? terminalCats.map(c => c.symbol) : ARABIC_LETTERS;
  }, [letterStats, activeProfile]);

  // Compute comprehensive aggregate statistics for the 7 Hawameem
  const report = useMemo(() => {
    return computeHawameemReport(surahs, letterStats, useAnalyticalWords);
  }, [surahs, letterStats, useAnalyticalWords]);

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeMeta?.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeMeta?.riwayah,
    }),
    [activeMushaf, activeMeta?.name, activeMeta?.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(
    () => [
      {
        scope: 'all',
        label: 'كامل بيانات سور الحواميم السبع',
        count: report.surahs.length,
        totalAvailableCount: report.surahs.length,
        description: 'يشمل الإحصاءات، الحروف، الانحرافات، مصفوفة التشابه (7×7)، القوافي، والفواتح بنصها الكامل.',
        buildPayload: () =>
          buildHawameemExportPayload({
            report,
            letterStats,
            activeLetters,
            activeSubTab,
            useAnalyticalWords,
            mushaf: exportMushafMeta,
            statisticalStandard: exportStandardMeta,
          }),
      },
    ],
    [report, letterStats, activeLetters, activeSubTab, useAnalyticalWords, exportMushafMeta, exportStandardMeta]
  );

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. Header Banner & Identity */}
      <div className="relative bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-5 sm:p-6 transition-colors shadow-xs">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="w-9 h-9 rounded-[6px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] font-bold flex items-center justify-center font-heading text-xl border border-[#B8935F]/40">
                حم
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
                مختبر مقارنة سور الحواميم السبع (آل حـم)
              </h1>
              <span className="px-2.5 py-0.5 rounded-[4px] text-xs font-bold font-mono bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20 dark:border-[#2B7470]/30">
                السور 40 — 46
              </span>
            </div>
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed max-w-4xl font-sans-arabic">
              دراسة إحصائية وتحليلية مقارنة للسور السبع المتتالية (غافر، فصلت، الشورى، الزخرف، الدخان، الجاثية، الأحقاف):
              البصمة الحرفية، الخريطة الحرارية، معلم بياني ورسوم إحصائية، والنسق الإيقاعي لفواتح التنزيل.
            </p>
          </div>

          {/* Action Tools */}
          <div className="flex items-center gap-2 self-end lg:self-center">
            <ExportMenu
              scopes={exportScopes}
              defaultScope="all"
              buttonLabel="تصدير النتائج"
              fileName={`hawameem_${activeMushaf}`}
              disabled={report.surahs.length === 0}
              variant="secondary"
              size="sm"
            />
          </div>
        </div>

        {/* 2. Macro Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5 pt-5 border-t border-[#DED8C9] dark:border-[#33433F]">
          {/* Card 1 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 text-[#53605E] dark:text-[#B7C1BC]">
              السور والموقع
            </div>
            <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
              7 سور مكية
            </div>
            <div className="text-[10px] mt-0.5 text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
              متوالية (40 إلى 46)
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 text-[#53605E] dark:text-[#B7C1BC]">
              مجموع الآيات
            </div>
            <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
              {report.totalHawameemVerses.toLocaleString()} آية
            </div>
            <div className="text-[10px] mt-0.5 text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
              {activeMushaf === 'madani' ? 'بالعد المدني (ورش)' : 'بالعد الكوفي (حفص)'}
            </div>
          </div>

          {/* Card 3 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 text-[#53605E] dark:text-[#B7C1BC]">
              الكلمات والحروف
            </div>
            <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
              {report.totalHawameemWords.toLocaleString()} كلمة
            </div>
            <div className="text-[10px] mt-0.5 font-mono text-[#53605E] dark:text-[#B7C1BC]">
              {report.totalHawameemLetters.toLocaleString()} حرفاً
            </div>
          </div>

          {/* Card 4 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 flex items-center justify-between text-[#1A5C5C] dark:text-[#C5A16A]">
              <span>تكرار حرف (ح)</span>
              <span className="font-heading text-sm">ح</span>
            </div>
            <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
              {report.totalHawameemHa.toLocaleString()}
            </div>
            <div className="text-[10px] mt-0.5 font-mono text-[#53605E] dark:text-[#B7C1BC]">
              {report.avgHawameemHaPct}% (المصحف {report.quranGlobalHaPct}%)
            </div>
          </div>

          {/* Card 5 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 flex items-center justify-between text-[#8C6B37] dark:text-[#C5A16A]">
              <span>تكرار حرف (م)</span>
              <span className="font-heading text-sm">م</span>
            </div>
            <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
              {report.totalHawameemMeem.toLocaleString()}
            </div>
            <div className="text-[10px] mt-0.5 font-mono text-[#53605E] dark:text-[#B7C1BC]">
              {report.avgHawameemMeemPct}% (المصحف {report.quranGlobalMeemPct}%)
            </div>
          </div>

          {/* Card 6 */}
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="text-[11px] font-bold font-sans-arabic mb-1 flex items-center justify-between text-[#1A5C5C] dark:text-[#C5A16A]">
              <span>مجموع (ح + م)</span>
              <span className="font-bold text-xs font-mono">حم</span>
            </div>
            <div className="text-base font-extrabold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
              {report.totalHawameemHaPlusMeem.toLocaleString()}
            </div>
            <div className="text-[10px] mt-0.5 font-mono text-[#53605E] dark:text-[#B7C1BC]">
              تمثل {report.avgHawameemHaPlusMeemPct}% من الحصيلة
            </div>
          </div>
        </div>
      </div>

      {/* Content Rendering */}
      <div>
        {activeSubTab === 'heatmap' && (
          <HawameemHeatmap 
            report={report} 
            letterStats={letterStats}
            onSelectSurah={onSelectSurah}
            onOpenInReader={onOpenInReader}
          />
        )}

        {activeSubTab === 'charts' && (
          <HawameemCharts 
            report={report}
            letterStats={letterStats}
          />
        )}

        {activeSubTab === 'matrix' && (
          <HawameemMatrix 
            report={report}
            activeMushaf={activeMushaf}
            onSelectSurah={onSelectSurah}
            onOpenInReader={onOpenInReader}
            onCompareWith={onCompareWith}
          />
        )}

        {activeSubTab === 'openings' && (
          <HawameemOpenings 
            report={report}
            onOpenInReader={onOpenInReader}
            onSelectSurah={onSelectSurah}
          />
        )}
      </div>
    </div>
  );
};

export const HawameemLab = React.memo(HawameemLabComponent);
