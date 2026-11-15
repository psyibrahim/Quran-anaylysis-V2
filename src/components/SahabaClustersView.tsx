// src/components/SahabaClustersView.tsx
// غرفة عناقيد وتصنيف السور (تحزيب الصحابة المأثور واستقلال الفاتحة ووضع سورة ق)

import React, { useState, useMemo } from 'react';
import {
  Layers,
  Sparkles,
  BookOpen,
  BarChart3,
  Table as TableIcon,
  ChevronRight,
  Flame,
  Activity,
  Search,
  GitCompare
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { SAHABA_CLUSTERS, AL_FATIHAH_META, computeClusterStats } from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { ClusteringMethodologyExplainer } from './ClusteringMethodologyExplainer';
import { SahabaClustersCharts } from './SahabaClustersCharts';
import { SahabaLetterHeatmap } from './SahabaLetterHeatmap';
import { SahabaClusterWordsAnalysis } from './SahabaClusterWordsAnalysis';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { ResearchLabShell, LabDrawer, ResearchLabNavItem } from './ui/ResearchLabShell';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';

interface SahabaClustersViewProps {
  surahs: SurahData[];
  similarityMatrix?: number[][];
  letterStats?: LetterStatsData;
  onSelectSurah: (surah: SurahData) => void;
  onCompare?: (surah1: number, surah2: number) => void;
}

type ClustersNavId =
  | 'overview'
  | 'rhythm-volume'
  | 'homogeneity-clr'
  | 'heatmap'
  | 'lexical'
  | 'table';

export const SahabaClustersView: React.FC<SahabaClustersViewProps> = ({
  surahs,
  similarityMatrix,
  letterStats: propsLetterStats,
  onSelectSurah,
  onCompare
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { letterStats: ctxLetterStats, activeMushaf } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const letterStats = propsLetterStats || ctxLetterStats;

  // Default view: focused summary of the 7 clusters + Al-Fatihah
  const [activeView, setActiveView] = useState<ClustersNavId>('overview');
  const [isMethodologyDrawerOpen, setIsMethodologyDrawerOpen] = useState<boolean>(false);
  const [inspectedClusterId, setInspectedClusterId] = useState<number | null>(null);
  const [drawerSurahQuery, setDrawerSurahQuery] = useState<string>('');

  const categoryCount = useMemo(() => getTerminalCategories(activeProfile).length, [activeProfile]);

  const fatihahSurah = useMemo(() => {
    return surahs.find(s => s.number === 1) || surahs[0];
  }, [surahs]);

  const clustersStats = useMemo(() => {
    return SAHABA_CLUSTERS.map(cDef => computeClusterStats(cDef, surahs, similarityMatrix, activeMushaf));
  }, [surahs, similarityMatrix, activeMushaf]);

  const totalQuranWords = useMemo(
    () => surahs.reduce((sum, s) => sum + s.totalWords, 0) || 77797,
    [surahs]
  );
  const totalQuranAyahs = useMemo(
    () => surahs.reduce((sum, s) => sum + s.totalAyahs, 0) || 6236,
    [surahs]
  );

  const inspectedCluster = useMemo(() => {
    if (inspectedClusterId === null) return null;
    if (inspectedClusterId === 0) return 'all';
    return clustersStats.find(c => c.clusterDef.id === inspectedClusterId) || null;
  }, [inspectedClusterId, clustersStats]);

  const filteredDrawerSurahs = useMemo(() => {
    const baseList =
      inspectedCluster === 'all'
        ? surahs
        : inspectedCluster
          ? inspectedCluster.surahs
          : [];
    if (!drawerSurahQuery.trim()) return baseList;
    const parsed = parseSearchQuery(drawerSurahQuery);
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return baseList.filter(s =>
      engine.isTextMatch(s.name, drawerSurahQuery, { mode: 'orthographic' }) ||
      parsed.terms.some(t => s.englishName.toLowerCase().includes(t.toLowerCase()) || s.number.toString() === t)
    );
  }, [inspectedCluster, surahs, drawerSurahQuery]);

  const navItems: ResearchLabNavItem[] = [
    { id: 'overview', label: 'ملخص العناقيد والفاتحة', icon: <Layers className="w-3.5 h-3.5" />, count: '7+1' },
    { id: 'rhythm-volume', label: 'الإيقاع والحجم والنزول', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'homogeneity-clr', label: 'التجانس وCLR', icon: <Activity className="w-3.5 h-3.5" />, count: '5D' },
    { id: 'heatmap', label: 'خريطة كثافة الحروف', icon: <Flame className="w-3.5 h-3.5" />, count: '28' },
    { id: 'lexical', label: 'التنوع المعجمي والكلمات', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'table', label: 'الجدول البانورامي', icon: <TableIcon className="w-3.5 h-3.5" /> },
  ];

  const openClusterInspector = (clusterId: number) => {
    setDrawerSurahQuery('');
    setInspectedClusterId(clusterId);
  };

  return (
    <div className="space-y-4">
      <ResearchLabShell
        title="عناقيد السور السبعة (تحزيب الصحابة المأثور)"
        subtitle="توزيع سور القرآن الكريم وفق التحزيب النبوي (فَمِي بِشَوْقٍ) مع استقلال سورة الفاتحة وإدراج ق في العنقود السادس"
        metaItems={[
          `${activeMushaf === 'madani' ? 'مصحف المدينة (ورش)' : 'مصحف الكوفي (حفص)'}`,
          '7 أحزاب + الفاتحة',
          `${surahs.length} سورة`,
          `${totalQuranAyahs.toLocaleString('en-US')} آية`,
          `${totalQuranWords.toLocaleString('en-US')} كلمة`,
          !isBaselineActive ? `معيار نشط: ${activeProfile.name} (${categoryCount} فئة)` : null,
        ]}
        sidebarTitle="واجهة التحليل"
        navItems={navItems}
        activeNavId={activeView}
        onSelectNav={(id) => setActiveView(id as ClustersNavId)}
        sidebarFooter="انقر على أي عنقود في الملخص أو الجدول لفتح درج فحص سوره والانتقال المباشر للمصحف أو المقارنة."
        drawerActions={[
          {
            id: 'cluster-surahs-browser',
            label: 'استعراض السور (114)',
            icon: <Search className="w-3.5 h-3.5" />,
            isActive: inspectedClusterId === 0,
            onClick: () => openClusterInspector(0),
            title: 'فتح درج البحث واستعراض جميع السور بحسب العنقود',
          },
          {
            id: 'methodology-drawer',
            label: 'المنهجية والضوابط',
            icon: <BookOpen className="w-3.5 h-3.5" />,
            isActive: isMethodologyDrawerOpen,
            onClick: () => setIsMethodologyDrawerOpen(true),
            title: 'فتح الشرح العلمي المفصل والضوابط المنهجية',
          },
        ]}
        toolGuide={
          <ToolGuideButton
            toolId="similarity-clusters"
            label="دليل الأداة"
            size="md"
            variant="outline"
            tooltipText="دليل عناقيد السور وتحزيب الصحابة"
          />
        }
      >
        {/* VIEW 1 (DEFAULT): FOCUSED SUMMARY OF THE 7 CLUSTERS + AL-FATIHAH */}
        {activeView === 'overview' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Key Executive Snapshot Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div
                className={`rounded-[8px] p-3 border ${
                  isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                }`}
              >
                <span className={`text-[11px] font-mono block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  التنظيم العام
                </span>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-[#0F1419] dark:text-[#F4F0E7]">
                  7 عناقيد + الفاتحة
                </div>
                <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                  تغطية كاملة لـ 114 سورة
                </span>
              </div>

              <div
                className={`rounded-[8px] p-3 border ${
                  isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                }`}
              >
                <span className={`text-[11px] font-mono block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  انحدار طول الآية
                </span>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-[#1A5C5C] dark:text-[#79A9A0]">
                  23.8 ← 4.9 ك/آية
                </div>
                <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                  تدرج إيقاعي تنازلي (-79%)
                </span>
              </div>

              <div
                className={`rounded-[8px] p-3 border ${
                  isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                }`}
              >
                <span className={`text-[11px] font-mono block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  العنقود السادس (ق)
                </span>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-[#8C6B37] dark:text-[#C5A16A]">
                  14 سورة
                </div>
                <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                  الصافات (37) إلى ق (50)
                </span>
              </div>

              <div
                className={`rounded-[8px] p-3 border ${
                  isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                }`}
              >
                <span className={`text-[11px] font-mono block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  حزب المفصل (C7)
                </span>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-[#0F1419] dark:text-[#F4F0E7]">
                  64 سورة (56.1%)
                </div>
                <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                  13.9% من كلمات المصحف
                </span>
              </div>
            </div>

            {/* Standalone Honored Card: Al-Fatihah */}
            <div
              className={`rounded-[8px] p-4 border transition-colors ${
                isLight ? 'bg-[#F7F2E8] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
              }`}
              style={{ borderRight: '4px solid #B8935F' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      #1
                    </span>
                    <h2 className="font-bold text-base font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(fatihahSurah.name)} · أم القرآن (مستقلة عن الأحزاب السبعة)
                    </h2>
                  </div>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                    {AL_FATIHAH_META.note}
                  </p>
                  <div className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                    {fatihahSurah.totalAyahs} آيات · {fatihahSurah.totalWords} كلمة · {fatihahSurah.totalChars} حرفاً · متوسط {fatihahSurah.avgAyahLengthWords} ك/آية
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectSurah(fatihahSurah)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-mono font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 border ${
                    isLight
                      ? 'bg-[#FBF9F2] hover:bg-[#EFECE2] text-[#8C6B37] border-[#B8935F]/50'
                      : 'bg-[#172322] hover:bg-[#1D2D2B] text-[#C5A16A] border-[#C5A16A]/40'
                  }`}
                >
                  <span>فحص الفاتحة</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Clean 7-Cluster Summary Grid (without dense scrolling chip boxes) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {clustersStats.map((stat) => {
                const cDef = stat.clusterDef;
                return (
                  <div
                    key={cDef.id}
                    className={`rounded-[8px] p-4 border flex flex-col justify-between gap-3 transition-colors ${
                      isLight
                        ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/40'
                        : 'bg-[#172322] border-[#33433F] hover:border-[#2B7470]/60'
                    }`}
                    style={{ borderTop: `3px solid ${cDef.color}` }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                            {cDef.name}: {cDef.traditionalLabel}
                          </h3>
                          <div className={`text-[11px] font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            {cDef.subtitle} · {stat.totalSurahs} سور ({stat.meccanCount} مكية / {stat.medinanCount} مدنية)
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openClusterInspector(cDef.id)}
                          className={`px-2.5 py-1 rounded-[5px] text-[11px] font-mono font-bold border transition-colors cursor-pointer shrink-0 ${
                            isLight
                              ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#E8F1EF]'
                              : 'bg-[#121C1B] border-[#33433F] text-[#79A9A0] hover:bg-[#183130]'
                          }`}
                        >
                          عرض السور ({stat.totalSurahs})
                        </button>
                      </div>

                      <p className={`text-xs leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                        {cDef.description}
                      </p>
                    </div>

                    {/* Crisp 3-Metric Strip */}
                    <div
                      className={`grid grid-cols-3 gap-2 py-2 px-2.5 rounded-[6px] border text-center font-mono tabular-nums ${
                        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                      }`}
                    >
                      <div>
                        <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                          الآيات
                        </span>
                        <strong className="text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          {stat.totalAyahs.toLocaleString('en-US')}
                        </strong>
                        <span className={`text-[9px] block ${isLight ? 'text-[#7B8885]' : 'text-[#8B9B96]'}`}>
                          ({stat.percentageOfQuranAyahs}%)
                        </span>
                      </div>

                      <div>
                        <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                          الكلمات
                        </span>
                        <strong className="text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          {stat.totalWords.toLocaleString('en-US')}
                        </strong>
                        <span className={`text-[9px] block ${isLight ? 'text-[#7B8885]' : 'text-[#8B9B96]'}`}>
                          ({stat.percentageOfQuranWords}%)
                        </span>
                      </div>

                      <div>
                        <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                          الإيقاع / الحروف
                        </span>
                        <strong className="text-xs text-[#1A5C5C] dark:text-[#79A9A0]">
                          {stat.avgAyahWords} ك/آ
                        </strong>
                        <span className={`text-[9px] block ${isLight ? 'text-[#7B8885]' : 'text-[#8B9B96]'}`}>
                          تجانس {stat.intraClusterCohesion}%
                        </span>
                      </div>
                    </div>

                    {/* Concise CLR & Dominant Letter Footer */}
                    <div
                      className={`flex items-center justify-between gap-2 text-[10px] font-mono pt-1 border-t ${
                        isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'
                      }`}
                    >
                      <span className="truncate font-heading">
                        الأبعد (CLR): #{stat.clrProfile.furthestSurahNumber}{' '}
                        {formatSurahName(stat.clrProfile.furthestSurahName)}
                      </span>
                      <span className="shrink-0">
                        {!stat.clrProfile.isOutlierTestEligible
                          ? 'غير مؤهل (n<10)'
                          : `M_max=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 2: RHYTHM, MAKKI/MADANI & VOLUME */}
        {activeView === 'rhythm-volume' && (
          <SahabaClustersCharts
            section="rhythm-volume"
            surahs={surahs}
            similarityMatrix={similarityMatrix}
            onSelectSurah={onSelectSurah}
          />
        )}

        {/* VIEW 3: MULTI-DIMENSIONAL HOMOGENEITY & CLR */}
        {activeView === 'homogeneity-clr' && (
          <SahabaClustersCharts
            section="homogeneity-clr"
            surahs={surahs}
            similarityMatrix={similarityMatrix}
            onSelectSurah={onSelectSurah}
          />
        )}

        {/* VIEW 4: LETTER DENSITY HEATMAP */}
        {activeView === 'heatmap' && (
          <SahabaLetterHeatmap
            surahs={surahs}
            letterStats={letterStats}
            onSelectSurah={onSelectSurah}
          />
        )}

        {/* VIEW 5: LEXICAL DIVERSITY (HD-D / MTLD / TOP WORDS) */}
        {activeView === 'lexical' && (
          <SahabaClusterWordsAnalysis
            surahs={surahs}
            onSelectSurah={onSelectSurah}
          />
        )}

        {/* VIEW 6: PANORAMIC COMPARISON TABLE */}
        {activeView === 'table' && (
          <div
            className={`rounded-[8px] p-4 overflow-x-auto border transition-colors ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}
          >
            <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-sm font-heading flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  <span>الجدول البانورامي المقارن للأحزاب السبعة</span>
                </h2>
                <p className={`text-xs font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  التدرج الرياضي في متوسط طول الآية والتجانس الحرفي (1-√JSD) والسورة الأبعد عن مركز CLR
                </p>
              </div>
            </div>

            <table className="w-full text-xs font-mono text-right border-collapse tabular-nums">
              <thead>
                <tr
                  className={`border-b text-xs font-bold ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
                  }`}
                >
                  <th className="py-2.5 px-3">العنقود</th>
                  <th className="py-2.5 px-3">المسمى الأثري</th>
                  <th className="py-2.5 px-3">نطاق السور</th>
                  <th className="py-2.5 px-3 text-center">العدد</th>
                  <th className="py-2.5 px-3 text-center">مكي / مدني</th>
                  <th className="py-2.5 px-3 text-center">إجمالي الآيات</th>
                  <th className="py-2.5 px-3 text-center">إجمالي الكلمات</th>
                  <th className="py-2.5 px-3 text-center text-[#1A5C5C] dark:text-[#79A9A0]">متوسط الآية</th>
                  <th className="py-2.5 px-3 text-center text-emerald-700 dark:text-emerald-400">الحروف (1-√JSD)</th>
                  <th className="py-2.5 px-3">السورة الأبعد (CLR)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#33433F]/60'}`}>
                <tr
                  onClick={() => onSelectSurah(fatihahSurah)}
                  className={`cursor-pointer ${
                    isLight
                      ? 'bg-[#F7F2E8] hover:bg-[#EFECE2] text-[#8C6B37] font-medium'
                      : 'bg-[#1E1A12] hover:bg-[#2A2416] text-[#C5A16A] font-medium'
                  }`}
                >
                  <td className="py-2 px-3 font-bold">الفاتحة</td>
                  <td className="py-2 px-3">أم القرآن</td>
                  <td className="py-2 px-3 font-heading">سورة الفاتحة (1)</td>
                  <td className="py-2 px-3 text-center">1</td>
                  <td className="py-2 px-3 text-center">مكية</td>
                  <td className="py-2 px-3 text-center">{fatihahSurah.totalAyahs}</td>
                  <td className="py-2 px-3 text-center">{fatihahSurah.totalWords}</td>
                  <td className="py-2 px-3 text-center font-bold">{fatihahSurah.avgAyahLengthWords} ك</td>
                  <td className="py-2 px-3 text-center text-[10px]">— (سورة مفردة)</td>
                  <td className="py-2 px-3 text-[10px]">— (مستقلة)</td>
                </tr>

                {clustersStats.map((stat) => {
                  const cDef = stat.clusterDef;
                  return (
                    <tr
                      key={cDef.id}
                      onClick={() => openClusterInspector(cDef.id)}
                      className={`cursor-pointer transition-colors ${
                        isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cDef.color }} />
                        <span>{cDef.name}</span>
                      </td>
                      <td className="py-2.5 px-3 font-heading">{cDef.traditionalLabel}</td>
                      <td className={`py-2.5 px-3 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                        {cDef.countRule}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{stat.totalSurahs}</td>
                      <td className={`py-2.5 px-3 text-center ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                        {stat.meccanCount} / {stat.medinanCount}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {stat.totalAyahs.toLocaleString('en-US')} ({stat.percentageOfQuranAyahs}%)
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {stat.totalWords.toLocaleString('en-US')} ({stat.percentageOfQuranWords}%)
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {stat.avgAyahWords} ك
                      </td>
                      <td
                        className="py-2.5 px-3 text-center font-bold text-emerald-700 dark:text-emerald-400"
                        title={`الوسيط: ${stat.homogeneityDimensions.letters_jsd.median.toFixed(2)}% | IQR: ${stat.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%`}
                      >
                        {stat.intraClusterCohesion}%
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-heading">
                        #{stat.clrProfile.furthestSurahNumber} {formatSurahName(stat.clrProfile.furthestSurahName)}{' '}
                        <span className="font-mono text-[10px] opacity-80">
                          ({!stat.clrProfile.isOutlierTestEligible
                            ? 'غير مؤهل: n<10'
                            : `M=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`})
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ResearchLabShell>

      {/* ON-DEMAND DRAWER 1: METHODOLOGY & GUARDRAILS */}
      <LabDrawer
        isOpen={isMethodologyDrawerOpen}
        onClose={() => setIsMethodologyDrawerOpen(false)}
        title="المنهجية العلمية وضوابط تحزيب الصحابة"
        subtitle="الإطار الإحصائي المعتمد للتجانس (1-√JSD, CLR n≥10) والتنوع المعجمي (HD-D, MTLD) وتأصيل سورة ق"
        icon={<BookOpen className="w-4 h-4" />}
        widthClassName="w-full sm:w-[600px] md:w-[700px] max-w-full"
      >
        <ClusteringMethodologyExplainer />
      </LabDrawer>

      {/* ON-DEMAND DRAWER 2: CLUSTER SURAHS INSPECTOR & GLOBAL SURAH SEARCH */}
      <LabDrawer
        isOpen={inspectedClusterId !== null}
        onClose={() => setInspectedClusterId(null)}
        title={
          inspectedCluster === 'all'
            ? 'استعراض وبحث السور (114 سورة)'
            : inspectedCluster
              ? `${inspectedCluster.clusterDef.name}: ${inspectedCluster.clusterDef.traditionalLabel}`
              : 'تفصيل سور العنقود'
        }
        subtitle={
          inspectedCluster === 'all'
            ? 'ابحث باسم السورة أو رقمها للانتقال مباشرة إلى بصمتها أو المقارنة'
            : inspectedCluster
              ? `${inspectedCluster.clusterDef.subtitle} · ${inspectedCluster.totalSurahs} سور · ${inspectedCluster.totalWords.toLocaleString('en-US')} كلمة`
              : undefined
        }
        icon={<Layers className="w-4 h-4" />}
      >
        {inspectedCluster && (
          <div className="space-y-4">
            {/* Quick Cluster Switcher Tabs inside Drawer */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openClusterInspector(0)}
                className={`px-2 py-1 rounded-[5px] text-[11px] font-mono border cursor-pointer ${
                  inspectedClusterId === 0
                    ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold'
                    : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                }`}
              >
                الكل (114)
              </button>
              {clustersStats.map((st) => (
                <button
                  key={st.clusterDef.id}
                  type="button"
                  onClick={() => openClusterInspector(st.clusterDef.id)}
                  className={`px-2 py-1 rounded-[5px] text-[11px] font-mono border cursor-pointer ${
                    inspectedClusterId === st.clusterDef.id
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold'
                      : isLight
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
                        : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                  }`}
                >
                  C{st.clusterDef.id} ({st.totalSurahs})
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#7B8885]' : 'text-[#8B9B96]'}`} />
              <input
                type="text"
                value={drawerSurahQuery}
                onChange={(e) => setDrawerSurahQuery(e.target.value)}
                placeholder="ابحث باسم السورة أو رقمها..."
                className={`w-full pr-9 pl-3 py-2 rounded-[6px] border text-xs outline-none ${
                  isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
                }`}
              />
            </div>

            {/* Dominant Letters & CLR summary for single cluster */}
            {inspectedCluster !== 'all' && (
              <div
                className={`p-3 rounded-[6px] border text-xs font-mono space-y-1.5 ${
                  isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>تجانس الحروف (1-√JSD): <strong>{inspectedCluster.intraClusterCohesion}%</strong></span>
                  <span>IQR: {inspectedCluster.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>الأحرف الأبرز:</span>
                  {inspectedCluster.dominantLetters.slice(0, 4).map(l => (
                    <span
                      key={l.letter}
                      className={`px-1.5 py-0.5 rounded border ${
                        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                      }`}
                    >
                      {l.letter} ({l.percentage}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Surahs List */}
            {filteredDrawerSurahs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7B8885]">
                لا توجد سور مطابقة للبحث.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredDrawerSurahs.map((s) => {
                  const isSpecialQaf = s.number === 50;
                  return (
                    <div
                      key={s.number}
                      className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 transition-colors ${
                        isSpecialQaf
                          ? isLight
                            ? 'bg-[#F7F2E8] border-[#B8935F]'
                            : 'bg-[#2A2416] border-[#C5A16A]/60'
                          : isLight
                            ? 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#1A5C5C]/40'
                            : 'bg-[#121C1B] border-[#33433F] hover:border-[#2B7470]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#7B8885]">#{s.number}</span>
                          <span className="font-heading font-bold text-sm truncate">{formatSurahName(s.name)}</span>
                          <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            {s.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                          {isSpecialQaf && (
                            <span className="text-[10px] font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              (سورة ق)
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                          {s.totalAyahs} آية · {s.totalWords.toLocaleString('en-US')} كلمة · {s.avgAyahLengthWords} ك/آية
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onCompare && s.number !== 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedClusterId(null);
                              onCompare(1, s.number);
                            }}
                            title="مقارنة مع الفاتحة"
                            className={`p-1.5 rounded-[5px] border text-xs cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#53605E] hover:text-[#1A5C5C]'
                                : 'bg-[#172322] border-[#33433F] text-[#A8BCB9] hover:text-[#79A9A0]'
                            }`}
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedClusterId(null);
                            onSelectSurah(s);
                          }}
                          className="px-2.5 py-1 rounded-[5px] bg-[#1A5C5C] hover:bg-[#144747] dark:bg-[#2B7470] text-white text-xs font-mono font-bold cursor-pointer transition-colors"
                        >
                          تحليل
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </LabDrawer>
    </div>
  );
};
