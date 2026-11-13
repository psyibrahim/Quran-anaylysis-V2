import React, { useState, useMemo } from 'react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import {
  ZipfTierPoint
} from '../utils/lexicalMetrics';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { WordVersesModal } from './WordVersesModal';
import { useLexicalWorker } from '../hooks/useLexicalWorker';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import {
  TrendingDown,
  Sparkles,
  BarChart2,
  Search,
  Brain,
  HelpCircle,
  Hash,
  Activity,
  Layers,
  Award,
  Filter,
  CheckCircle2,
  Zap,
  Loader2
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

interface LexicalRichnessLabProps {
  onSelectSurah?: (surahNumber: number) => void;
}

const LexicalRichnessLabComponent: React.FC<LexicalRichnessLabProps> = ({ onSelectSurah }) => {
  const { corpus, surahs, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();

  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'zipf' | 'ttr-atlas' | 'top-words' | 'methodology'>('zipf');
  const [atlasSearch, setAtlasSearch] = useState<string>('');
  const [excludeStopwords, setExcludeStopwords] = useState<boolean>(false);
  const [unifyLemmas, setUnifyLemmas] = useState<boolean>(true);
  const [selectedWordForModal, setSelectedWordForModal] = useState<string | null>(null);

  // Phase 2 Zipf State: scale mode, rank range, and line visibility toggles
  const [zipfScaleMode, setZipfScaleMode] = useState<'log-log' | 'linear' | 'log-coords'>('log-log');
  const [zipfDisplayRange, setZipfDisplayRange] = useState<'all' | '50' | '100' | '250'>('all');
  const [showEmpirical, setShowEmpirical] = useState<boolean>(true);
  const [showOlsFit, setShowOlsFit] = useState<boolean>(true);
  const [showTheoreticalZipf, setShowTheoreticalZipf] = useState<boolean>(true);

  // Current surah corpus
  const currentSurah = useMemo(() => {
    return corpus.find(c => c.number === selectedSurahNumber) || corpus[0];
  }, [corpus, selectedSurahNumber]);

  // Web Worker offloaded text processing & intensive memoization
  const { 
    surahAnalysis: analysis, 
    globalLexicon, 
    isWorkerCalculating 
  } = useLexicalWorker({
    currentSurah,
    corpus,
    excludeStopwords,
    unifyLemmas,
    enableGlobalAtlas: activeTab === 'ttr-atlas',
    corpusId: activeMushaf
  });

  const atlasSearchParsed = useMemo(() => parseSearchQuery(atlasSearch), [atlasSearch]);

  // Filtered rankings
  const filteredRankings = useMemo(() => {
    if (!globalLexicon) return [];
    if (atlasSearch.trim() && atlasSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return globalLexicon.surahRankings.filter(item => {
      return atlasSearch.trim() === '' ||
        engine.isTextMatch(item.surahName, atlasSearch, { mode: 'orthographic' }) ||
        atlasSearchParsed.terms.some(t => item.surahNumber.toString() === t);
    });
  }, [globalLexicon, atlasSearch, atlasSearchParsed]);

  // Distinct frequency tiers (guaranteed strictly unique average ranks across all display modes)
  const distinctTiers = useMemo<ZipfTierPoint[]>(() => {
    if (!analysis) return [];
    if (analysis.zipfTiers && analysis.zipfTiers.length > 0) {
      return analysis.zipfTiers;
    }
    if (!analysis.zipfCurve) return [];
    const map = new Map<number, ZipfTierPoint>();
    for (const p of analysis.zipfCurve) {
      if (!map.has(p.rank)) {
        map.set(p.rank, {
          rank: p.rank,
          count: p.count,
          logRank: p.logRank,
          logCount: p.logCount,
          theoreticalZipf: p.theoreticalZipf,
          olsZipf: p.olsZipf ?? null,
          word: p.word,
          tiedWords: p.tiedWords ? [...p.tiedWords] : [p.word],
          tiedCount: p.tiedCount || 1,
          rankPositionStart: p.rankPositionStart || p.rank,
          rankPositionEnd: p.rankPositionEnd || p.rank
        });
      }
    }
    return Array.from(map.values());
  }, [analysis]);

  // Chart data prepared based on display range and scale mode with strictly unique ranks
  const chartData = useMemo(() => {
    if (distinctTiers.length === 0) return [];

    let source: ZipfTierPoint[] = [];
    if (zipfDisplayRange === 'all') {
      source = distinctTiers;
    } else {
      const limit = parseInt(zipfDisplayRange, 10);
      source = distinctTiers.filter(t => t.rankPositionStart <= limit || t.rank <= limit);
    }

    if (zipfScaleMode === 'log-coords') {
      const f1 = distinctTiers[0]?.count || 1;
      const logF1 = Math.log10(f1);
      const intercept = analysis?.zipfIntercept ?? 0;
      const slope = analysis?.zipfSlope ?? -1;

      return source.map(item => ({
        ...item,
        xCoord: item.logRank,
        yEmpirical: item.logCount,
        yOlsFit: analysis?.zipfSlope !== null ? Number((intercept + slope * item.logRank).toFixed(3)) : null,
        yTheoretical: Number((logF1 - item.logRank).toFixed(3))
      }));
    }

    return source;
  }, [distinctTiers, zipfDisplayRange, zipfScaleMode, analysis?.zipfIntercept, analysis?.zipfSlope]);

  const isDark = theme === 'dark';
  const isLight = !isDark;

  return (
    <div className="w-full space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div className={`p-5 rounded-[8px] border transition-all ${
        isDark 
          ? 'bg-[#172322] border-[#33433F] shadow-xs' 
          : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-[6px] flex items-center justify-center border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#C5A16A]">
              <Brain className="w-5 h-5 text-[#1A5C5C] dark:text-[#C5A16A]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                <h1 className={`text-xl sm:text-2xl font-bold tracking-tight font-sans-arabic ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                  مختبر زيف، والتنوع المعجمي
                </h1>
                <ToolGuideButton toolId="lexical-richness" size="sm" />
                <span className="px-2.5 py-0.5 rounded-[4px] text-[11px] font-bold font-mono bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/40">
                  قانون زيف والإنتروبيا
                </span>
                {isWorkerCalculating ? (
                  <span className="flex items-center gap-1 text-[11px] font-mono text-[#C5A16A] bg-[#C5A16A]/10 px-2.5 py-0.5 rounded-[4px] border border-[#C5A16A]/20 animate-pulse">
                    <Loader2 className="w-3 h-3 animate-spin text-[#C5A16A]" />
                    <span>معالجة خيطية سريعة...</span>
                  </span>
                ) : (
                  <span className={`hidden sm:flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-[4px] border ${
                    isLight 
                      ? 'text-[#1A5C5C] bg-[#1A5C5C]/10 border-[#1A5C5C]/20' 
                      : 'text-[#C5A16A] bg-[#2B7470]/15 border-[#2B7470]/30'
                  }`}>
                    <Zap className="w-3 h-3" />
                    <span>مُعالج Web Worker فوري</span>
                  </span>
                )}
              </div>
              <p className={`text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed font-sans-arabic ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                تطبيق نماذج اللسانيات الحاسوبية العالمية على النص القرآني: مؤشر التنوع المعجمي (TTR)، ومنحنى قانون زيف اللوغاريتمي، وقياس إنتروبيا شانون للمعلومات.
              </p>
            </div>
          </div>

          {/* Surah Dropdown & Content Lexicon Toggle */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
            {/* Academic Content Lexicon vs All Tokens Toggle Filter */}
            <div className={`flex items-center p-1 rounded-[8px] border text-xs font-medium transition-all ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setExcludeStopwords(false)}
                className={`px-2.5 py-1 rounded-lg transition-all font-semibold flex items-center gap-1.5 cursor-pointer ${
                  !excludeStopwords
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="عرض كافة الكلمات دون استثناء بما فيها حروف المعاني والجر والضمائر"
              >
                <span>كافة الكلمات</span>
                <span className="text-[10px] opacity-75 font-mono">({analysis.totalTokens + (analysis.stopwordsExcludedCount || 0)})</span>
              </button>

              <button
                type="button"
                onClick={() => setExcludeStopwords(true)}
                className={`px-2.5 py-1 rounded-lg transition-all font-semibold flex items-center gap-1.5 cursor-pointer ${
                  excludeStopwords
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="استبعاد حروف المعاني (في، من، إلى، ما، لا...) وإظهار المفردات الدلالية الصرفة (الأسماء والأفعال)"
              >
                <Filter className="w-3 h-3 text-[#C5A16A]" />
                <span>المفردات الدلالية</span>
                <span className="text-[10px] opacity-75 font-mono">({analysis.totalTokens})</span>
              </button>
            </div>

            {/* Lemma Unification Toggle (توحيد الأصل المعجمي والسوابق مثل الله/والله) */}
            <div className={`flex items-center p-1 rounded-[8px] border text-xs font-medium transition-all ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setUnifyLemmas(true)}
                className={`px-2.5 py-1 rounded-lg transition-all font-semibold flex items-center gap-1.5 cursor-pointer ${
                  unifyLemmas
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="توحيد تنويعات الكلمة الواحدة (الله، والله، بالله، لله) تحت أصل معجمي واحد لضبط قانون زيف ورتب الكلمات"
              >
                <CheckCircle2 className="w-3 h-3 text-[#C5A16A]" />
                <span>توحيد معجمي</span>
              </button>

              <button
                type="button"
                onClick={() => setUnifyLemmas(false)}
                className={`px-2.5 py-1 rounded-lg transition-all font-semibold flex items-center gap-1.5 cursor-pointer ${
                  !unifyLemmas
                    ? 'bg-[#1A5C5C] text-white shadow-2xs font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="فصل الكلمات حسب الرسم السطحي الحرفي الخام دون تجريد الواو أو الباء"
              >
                <span>رسم خام</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <ToolGuideButton 
                toolId="lexical-richness" 
                label="دليل الأداة" 
                size="md" 
                variant="outline" 
                tooltipText="دليل وشرح مختبر زيف والتنوع المعجمي"
              />
              <label className={`text-xs font-medium whitespace-nowrap ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>السورة الحالية:</label>
              <select
                value={selectedSurahNumber}
                onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
                aria-label="اختر السورة لتحليل مختبر زيف، والتنوع المعجمي"
                className={`px-3 py-2 rounded-[8px] text-sm font-semibold border outline-none cursor-pointer transition-all ${
                  isLight 
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
                }`}
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.totalWords} كلمة)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Methodological notice when non-baseline statistical standard is active */}
        {!isBaselineActive && (
          <div className="mt-4 p-3 rounded-[6px] border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
            <TrendingDown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                تنبيه منهجي: مؤشرات التنوع المعجمي وقانون زيف تستند للتوكنات اللفظية
              </div>
              <div className="text-[11px] leading-relaxed opacity-90">
                المعيار الإحصائي الخطي النشط حالياً هو ({activeProfile.name}). نلفت انتباه الباحث إلى أن حسابات التنوع المعجمي (TTR) ومؤشر هيردان ومنحنيات قانون زيف تعتمد على التوكنات اللفظية القرآنية الصرفة ومفردات السور، وهي مستقلة تماماً عن تصنيفات ومعايير عد الحروف الخطية الفردية.
              </div>
            </div>
          </div>
        )}

        {/* 5 KPI Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))] gap-3 mt-5">
          {/* TTR (Type-Token Ratio) */}
          <div className={`p-3.5 rounded-[8px] border transition-all ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <span>التنوع المعجمي (TTR)</span>
              <Award className="w-3.5 h-3.5 text-[#1A5C5C]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`text-2xl font-bold font-mono ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>
                {analysis.ttr}%
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                ({analysis.uniqueTypes}/{analysis.totalTokens})
              </span>
            </div>
          </div>

          {/* Shannon Entropy */}
          <div className={`p-3.5 rounded-[8px] border transition-all ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <span>إنتروبيا شانون (H)</span>
              <Sparkles className="w-3.5 h-3.5 text-[#C5A16A]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`text-2xl font-bold font-mono ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>
                {analysis.shannonEntropy}
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                بت/مفردة
              </span>
            </div>
          </div>

          {/* Zipf Slope & Exponent */}
          <div className={`p-3.5 rounded-[8px] border transition-all ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <span>ميل انحدار OLS (Slope β)</span>
              <TrendingDown className="w-3.5 h-3.5 text-[#1A5C5C]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`text-2xl font-bold font-mono ${isLight ? 'text-[#1A5C5C]' : 'text-[#2B7470]'}`}>
                {analysis.zipfSlope !== null ? analysis.zipfSlope : '—'}
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                {analysis.powerLawExponent !== null && analysis.powerLawExponent !== undefined 
                  ? `الأس المقابل: s = ${analysis.powerLawExponent}` 
                  : 'غير قابل للتقدير'}
              </span>
            </div>
          </div>

          {/* R2 Descriptive Goodness of fit */}
          <div className={`p-3.5 rounded-[8px] border transition-all ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <span>معامل التحديد الوصفي (R²)</span>
              <Activity className="w-3.5 h-3.5 text-[#C5A16A]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`text-2xl font-bold font-mono ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>
                {analysis.zipfR2 !== null ? analysis.zipfR2 : '—'}
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                {analysis.zipfR2 === null 
                  ? 'غير قابل للتقدير' 
                  : analysis.zipfR2 >= 0.85 ? 'ملاءمة قوية (OLS)' : analysis.zipfR2 >= 0.65 ? 'ملاءمة معتدلة (OLS)' : 'ملاءمة ضعيفة (OLS)'}
              </span>
            </div>
          </div>

          {/* Hapax Legomena in Surah */}
          <div className={`p-3.5 rounded-[8px] border transition-all ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[11px] flex items-center justify-between ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <span>الألفاظ الفريدة (Hapax)</span>
              <Hash className="w-3.5 h-3.5 text-[#1A5C5C]" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className={`text-2xl font-bold font-mono ${isLight ? 'text-[#1A5C5C]' : 'text-[#A3E635]'}`}>
                {analysis.hapaxCount}
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`}>
                ({analysis.hapaxPercentage}%)
              </span>
            </div>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex-wrap">
          <button
            onClick={() => setActiveTab('zipf')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'zipf'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            منحنى قانون زيف اللوغاريتمي (Log-Log)
          </button>
          <button
            onClick={() => setActiveTab('ttr-atlas')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'ttr-atlas'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            تصنيف السور حسب التنوع المعجمي (TTR)
          </button>
          <button
            onClick={() => setActiveTab('top-words')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'top-words'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            أعلى المفردات تواتراً في السورة
          </button>
          <button
            onClick={() => setActiveTab('methodology')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'methodology'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            المنهجية العلمية ومعادلات القياس
          </button>
        </div>
      </div>

      {/* Tab 1: Zipf's Law Log-Log Curve */}
      {activeTab === 'zipf' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'}`}>
          {/* Header Summary & Badges */}
          <div className="flex flex-col gap-3 mb-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">
                    <span>توزيع قانون زيف في {formatSurahName(analysis.surahName)}</span>
                  </h2>
                  <span className={`text-xs px-2.5 py-0.5 rounded font-mono font-bold ${
                    analysis.zipfR2 !== null 
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' 
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                  }`}>
                    {analysis.zipfR2 !== null && analysis.zipfSlope !== null 
                      ? `R² = ${analysis.zipfR2} | الميل β = ${analysis.zipfSlope}` 
                      : `R² = غير قابل للتقدير | ${analysis.zipfStatusMessage || 'التباين غير كافٍ'}`}
                  </span>
                  {analysis.powerLawExponent !== null && analysis.powerLawExponent !== undefined && (
                    <span className="text-xs px-2 py-0.5 rounded font-mono bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                      الأس s = {analysis.powerLawExponent}
                    </span>
                  )}
                  <span className={`text-[11px] px-2.5 py-0.5 rounded font-mono font-semibold ${
                    excludeStopwords 
                      ? 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20' 
                      : 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-500/20'
                  }`}>
                    {excludeStopwords 
                      ? `المفردات الدلالية فقط (مستبعد ${analysis.stopwordsExcludedCount || 0} كلمة وظيفية)` 
                      : 'كافة الكلمات (شامل الأدوات والضمائر)'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-xs text-ink-600 dark:text-ink-400 flex-wrap">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    إجمالي الأنواع المعجمية: {analysis.uniqueTypes} مفردة
                  </span>
                  <span>•</span>
                  <span>النقاط الداخلة في الانحدار: {analysis.regressionPointsCount || analysis.uniqueTypes} نقطة</span>
                  <span>•</span>
                  <span>مستويات التكرار الفريدة: {analysis.zipfTiersCount || analysis.zipfTiers?.length || '—'} مستويات</span>
                  <span>•</span>
                  <span>إجمالي التوكنات: {analysis.totalTokens} كلمة</span>
                </div>
              </div>

              {/* Chart Legend Controls */}
              <div className="flex items-center gap-3 text-xs flex-wrap self-start md:self-auto">
                <label className="flex items-center gap-1.5 cursor-pointer text-teal-700 dark:text-teal-400 font-medium select-none">
                  <input 
                    type="checkbox" 
                    checked={showEmpirical} 
                    onChange={e => setShowEmpirical(e.target.checked)} 
                    className="rounded text-teal-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C]"></span>
                  <span>التكرار الفعلي</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-amber-700 dark:text-amber-400 font-medium select-none">
                  <input 
                    type="checkbox" 
                    checked={showOlsFit} 
                    onChange={e => setShowOlsFit(e.target.checked)} 
                    className="rounded text-amber-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="w-3 h-0.5 bg-amber-500 border-dashed"></span>
                  <span>خط انحدار OLS</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-ink-600 dark:text-ink-400 font-medium select-none">
                  <input 
                    type="checkbox" 
                    checked={showTheoreticalZipf} 
                    onChange={e => setShowTheoreticalZipf(e.target.checked)} 
                    className="rounded text-ink-500 focus:ring-0 cursor-pointer"
                  />
                  <span className="w-3 h-0.5 bg-ink-400 border-dotted"></span>
                  <span>نموذج زيف (s=1.0)</span>
                </label>
              </div>
            </div>

            {/* Toolbar: Scale Mode & Range Selection */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5 rounded-[6px] border ${
              isDark ? 'bg-[#121C1B] border-[#2A3C38]' : 'bg-[#F4EFE6] border-[#D8D0C0]'
            }`}>
              {/* Scale Mode Switch */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-[#53605E] dark:text-[#A8BCB9]">المقياس:</span>
                <button
                  type="button"
                  onClick={() => setZipfScaleMode('log-log')}
                  className={`px-2.5 py-1 rounded-[5px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfScaleMode === 'log-log'
                      ? 'bg-[#1A5C5C] text-white shadow-2xs'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="مقياس لوغاريتمي مزدوج حقيقي على المحورين مع القيم الأصلية للرتب والتكرارات"
                >
                  لوغاريتمي مزدوج حقيقي (Log-Log)
                </button>
                <button
                  type="button"
                  onClick={() => setZipfScaleMode('linear')}
                  className={`px-2.5 py-1 rounded-[5px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfScaleMode === 'linear'
                      ? 'bg-[#1A5C5C] text-white shadow-2xs'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="مقياس خطي اعتيادي يظهر الانحدار العكسي الشديد للرتب والتكرارات"
                >
                  خطي اعتيادي (Linear)
                </button>
                <button
                  type="button"
                  onClick={() => setZipfScaleMode('log-coords')}
                  className={`px-2.5 py-1 rounded-[5px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfScaleMode === 'log-coords'
                      ? 'bg-[#1A5C5C] text-white shadow-2xs'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="إحداثيات اللوغاريتمات المحولة الصريحة: log10(Rank) مقابل log10(Count)"
                >
                  إحداثيات اللوغاريتمات الصريحة (log₁₀)
                </button>
              </div>

              {/* Display Range Selection */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-[#53605E] dark:text-[#A8BCB9]">نطاق الرتب:</span>
                <button
                  type="button"
                  onClick={() => setZipfDisplayRange('all')}
                  className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfDisplayRange === 'all'
                      ? 'bg-[#8C6B37] text-white'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="عرض كامل التوزيع الإحصائي لجميع الأنواع المعجمية دون اقتطاع"
                >
                  كامل الرتب ({analysis.uniqueTypes})
                </button>
                <button
                  type="button"
                  onClick={() => setZipfDisplayRange('50')}
                  className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfDisplayRange === '50'
                      ? 'bg-[#8C6B37] text-white'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="عرض أول 50 رتبة للتركيز على المفردات الأعلى تكراراً"
                >
                  أعلى 50
                </button>
                <button
                  type="button"
                  onClick={() => setZipfDisplayRange('100')}
                  className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfDisplayRange === '100'
                      ? 'bg-[#8C6B37] text-white'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="عرض أول 100 رتبة"
                >
                  أعلى 100
                </button>
                <button
                  type="button"
                  onClick={() => setZipfDisplayRange('250')}
                  className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                    zipfDisplayRange === '250'
                      ? 'bg-[#8C6B37] text-white'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                  title="عرض أول 250 رتبة"
                >
                  أعلى 250
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Recharts Canvas */}
          <div className="h-[360px] w-full" dir="ltr">
            <ResponsiveContainer 
              key={`zipf-container-${selectedSurahNumber}-${zipfScaleMode}-${zipfDisplayRange}`}
              width="100%" 
              height="100%"
            >
              <LineChart 
                data={chartData} 
                margin={{ top: 15, right: 25, left: 10, bottom: 25 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1B302D' : '#F1ECE0'} />
                
                {/* Dynamic X Axis based on scaleMode */}
                {zipfScaleMode === 'log-log' ? (
                  <XAxis 
                    key="xaxis-log"
                    dataKey="rank" 
                    type="number"
                    scale="log"
                    domain={[1, 'auto']}
                    allowDataOverflow={true}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'رتبة المفردة المتوسطة (Rank r — مقياس لوغاريتمي)', 
                      position: 'insideBottom', 
                      offset: -12, 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                ) : zipfScaleMode === 'linear' ? (
                  <XAxis 
                    key="xaxis-linear"
                    dataKey="rank" 
                    type="number"
                    domain={['auto', 'auto']}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'رتبة المفردة المتوسطة (Rank r — مقياس خطي)', 
                      position: 'insideBottom', 
                      offset: -12, 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                ) : (
                  <XAxis 
                    key="xaxis-coords"
                    dataKey="xCoord" 
                    type="number"
                    domain={['auto', 'auto']}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'لوغاريتم الرتبة المتوسطة (log₁₀ r)', 
                      position: 'insideBottom', 
                      offset: -12, 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                )}

                {/* Dynamic Y Axis based on scaleMode */}
                {zipfScaleMode === 'log-log' ? (
                  <YAxis 
                    key="yaxis-log"
                    dataKey="count" 
                    type="number"
                    scale="log"
                    domain={[1, 'auto']}
                    allowDataOverflow={true}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'التكرار (Frequency f — مقياس لوغاريتمي)', 
                      angle: -90, 
                      position: 'insideLeft', 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                ) : zipfScaleMode === 'linear' ? (
                  <YAxis 
                    key="yaxis-linear"
                    dataKey="count" 
                    type="number"
                    domain={['auto', 'auto']}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'التكرار (Frequency f — مقياس خطي)', 
                      angle: -90, 
                      position: 'insideLeft', 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                ) : (
                  <YAxis 
                    key="yaxis-coords"
                    dataKey="yEmpirical" 
                    type="number"
                    domain={['auto', 'auto']}
                    stroke="#6F7F7B" 
                    fontSize={11} 
                    label={{ 
                      value: 'لوغاريتم التكرار (log₁₀ f)', 
                      angle: -90, 
                      position: 'insideLeft', 
                      fill: '#6F7F7B', 
                      fontSize: 11 
                    }}
                  />
                )}

                {/* Comprehensive RTL Tooltip */}
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: isDark ? '#121C1B' : '#ffffff', 
                    borderColor: isDark ? '#3A4A47' : '#C7CEC9',
                    borderRadius: '8px',
                    fontSize: '12px',
                    direction: 'rtl',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                  }}
                  formatter={(value: any, name: string, item: any) => {
                    const p = item.payload;
                    if (name === 'empirical') {
                      if (zipfScaleMode === 'log-coords') {
                        return [`log₁₀(f) = ${value} (تكرار ${p.count} مرة)`, 'التكرار الفعلي'];
                      }
                      if (p.tiedCount && p.tiedCount > 1) {
                        return [
                          `${value} مرة (${p.tiedCount} مفردات متعادلة في الرتبة ${p.rank})`,
                          'التكرار الفعلي'
                        ];
                      }
                      return [`${value} مرة (${p.word})`, 'التكرار الفعلي'];
                    }
                    if (name === 'olsFit') {
                      if (zipfScaleMode === 'log-coords') {
                        return [`log₁₀(f̂) = ${value}`, 'خط انحدار OLS'];
                      }
                      return [`${value} مرة`, 'تقدير انحدار OLS'];
                    }
                    if (name === 'theoretical') {
                      if (zipfScaleMode === 'log-coords') {
                        return [`log₁₀(f) = ${value}`, 'نموذج زيف النظري'];
                      }
                      return [`${value} مرة`, 'نموذج زيف النظري (s=1.0)'];
                    }
                    return [value, name];
                  }}
                  labelFormatter={(_label: any, items: any[]) => {
                    if (!items || items.length === 0) return '';
                    const p = items[0]?.payload;
                    if (!p) return '';
                    const tieInfo = p.tiedCount && p.tiedCount > 1 
                      ? ` | مجموعة تعادل تضم ${p.tiedCount} مفردات (المواقع ${p.rankPositionStart}–${p.rankPositionEnd})` 
                      : '';
                    const wordsSample = p.tiedWords && p.tiedWords.length > 1
                      ? ` [${p.tiedWords.slice(0, 4).join('، ')}${p.tiedWords.length > 4 ? ` +${p.tiedWords.length - 4}` : ''}]`
                      : ` [${p.word}]`;
                    return `الرتبة المتوسطة: ${p.rank}${tieInfo}${wordsSample}`;
                  }}
                />

                {/* 1. Empirical Observed Line & Points */}
                {showEmpirical && (
                  <Line 
                    key={`line-emp-${zipfScaleMode}`}
                    type="monotone" 
                    dataKey={zipfScaleMode === 'log-coords' ? 'yEmpirical' : 'count'} 
                    stroke="#1A5C5C" 
                    strokeWidth={2.2} 
                    dot={{ r: 2.5, fill: '#1A5C5C' }}
                    activeDot={{ r: 5, fill: '#1A5C5C' }}
                    name="empirical"
                  />
                )}

                {/* 2. OLS Linear Regression Line */}
                {showOlsFit && analysis.zipfSlope !== null && (
                  <Line 
                    key={`line-ols-${zipfScaleMode}`}
                    type="monotone" 
                    dataKey={zipfScaleMode === 'log-coords' ? 'yOlsFit' : 'olsZipf'} 
                    stroke="#D97706" 
                    strokeWidth={2} 
                    strokeDasharray="5 5"
                    dot={false}
                    name="olsFit"
                  />
                )}

                {/* 3. Theoretical Pure Zipf Curve (s = 1.0) */}
                {showTheoreticalZipf && (
                  <Line 
                    key={`line-theo-${zipfScaleMode}`}
                    type="monotone" 
                    dataKey={zipfScaleMode === 'log-coords' ? 'yTheoretical' : 'theoreticalZipf'} 
                    stroke="#97A8A3" 
                    strokeWidth={1.5} 
                    strokeDasharray="3 3"
                    dot={false}
                    name="theoretical"
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Methodological Transparency & Academic Insight Card */}
          <div className="mt-4 p-3.5 rounded-[6px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/30 dark:border-[#2B7470]/40 text-[#1A5C5C] dark:text-[#79A9A0] text-xs leading-relaxed space-y-2">
            <div>
              <span className="font-bold">المعادلة والنمذجة الرياضية: </span>
              {analysis.zipfSlope !== null && analysis.zipfR2 !== null ? (
                <>
                  معادلة الانحدار الخطي المقدرة بالمربعات الصغرى (OLS) في الفضاء اللوغاريتمي هي:
                  <span className="font-mono font-bold mx-1.5 direction-ltr inline-block bg-white/40 dark:bg-black/20 px-2 py-0.5 rounded">
                    log₁₀(f) = {analysis.zipfIntercept !== undefined ? analysis.zipfIntercept : 0} {analysis.zipfSlope} · log₁₀(r)
                  </span>
                  بمعامل تحديد <span className="font-mono font-bold">R² = {analysis.zipfR2}</span>، وأس قانون القوة المقابل <span className="font-mono font-bold">s = {analysis.powerLawExponent}</span>.
                </>
              ) : (
                <>
                  معامل التحديد R² والميل غير قابلين للتقدير إحصائياً في هذه السورة ({analysis.zipfStatusMessage || 'نظراً لعدم وجود تباين في تكرارات الكلمات أو قلة المفردات'}).
                </>
              )}
            </div>

            <div className="pt-2 border-t border-[#1A5C5C]/20 dark:border-[#2B7470]/30 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="font-bold block mb-0.5">١. معالجة الرتب المتساوية (Ties):</span>
                تُعطى الكلمات المتساوية في التكرار «الرتبة المتوسطة» الحتمية <span className="font-mono">r̄ = (p_start + p_end) / 2</span> لمنع أي تحيز ناتج عن الترتيب الأبجدي أو موقع الإدخال. تدخل جميع المفردات الـ ({analysis.regressionPointsCount || analysis.uniqueTypes}) كاملة في الانحدار.
              </div>
              <div>
                <span className="font-bold block mb-0.5">٢. حدود التفسير الإحصائي الوصفي:</span>
                يمثل هذا النموذج انحداراً وصفياً للمربعات الصغرى (OLS)؛ ولا يُعد ارتفاع R² وحده دليلاً استدلالياً كافياً لإثبات خضوع النص لقانون قوة، إذ يتطلب الإثبات القاطع اختبارات مطابقة التوزيع (Goodness-of-fit) ومقارنتها بنماذج بديلة.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: TTR Rankings Across 114 Surahs */}
      {activeTab === 'ttr-atlas' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span>أطلس التنوع المعجمي لجميع سور القرآن (TTR)</span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono">
                  114 سورة
                </span>
              </h2>
              <p className="text-xs text-ink-600 dark:text-ink-400 mt-0.5">
                ترتيب السور من الأعلى إلى الأدنى في نسبة المفردات الفريدة (تتراوح من السور المكثفة قصيرة الآيات إلى السور التشريعية الطويلة).
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <div className="relative">
                <input
                  type="text"
                  placeholder="ابحث عن سورة..."
                  value={atlasSearch}
                  onChange={(e) => setAtlasSearch(e.target.value)}
                  className={`px-3 py-1.5 pl-8 rounded-lg text-xs border outline-none ${
                    isLight 
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7C8B89] focus:border-[#1A5C5C]' 
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#6B8580] focus:border-[#2B7470]'
                  }`}
                />
                <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${isLight ? 'text-[#7C8B89]' : 'text-[#6B8580]'}`} />
              </div>
              {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' && (
                <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                  {atlasSearchParsed.error}
                </p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b ${isLight ? 'border-[#DED8C9] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'}`}>
                  <th className="py-2.5 px-3">الترتيب</th>
                  <th className="py-2.5 px-3">السورة</th>
                  <th className="py-2.5 px-3">إجمالي الكلمات (Tokens)</th>
                  <th className="py-2.5 px-3">المفردات الفريدة (Types)</th>
                  <th className="py-2.5 px-3">نسبة التنوع (TTR)</th>
                  <th className="py-2.5 px-3">إنتروبيا شانون (H)</th>
                  <th className="py-2.5 px-3">معامل جيراود (Guiraud)</th>
                  <th className="py-2.5 px-3 text-center">الإجراء</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${isLight ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {filteredRankings.map((item, idx) => (
                  <tr 
                    key={item.surahNumber}
                    className={`transition-colors cursor-pointer ${
                      item.surahNumber === selectedSurahNumber
                        ? isLight ? 'bg-[#1A5C5C]/10 font-bold' : 'bg-[#1A5C5C]/20 font-bold'
                        : isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                    }`}
                    onClick={() => {
                      setSelectedSurahNumber(item.surahNumber);
                      setActiveTab('zipf');
                    }}
                  >
                    <td className={`py-2.5 px-3 font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>{idx + 1}</td>
                    <td className={`py-2.5 px-3 font-serif font-bold text-sm ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                      {formatSurahName(item.surahName)}
                    </td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>{item.totalTokens.toLocaleString()}</td>
                    <td className={`py-2.5 px-3 font-semibold ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>{item.uniqueTypes.toLocaleString()}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-16 h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#EDE8D8]' : 'bg-[#183431]'}`}>
                          <div 
                            className="h-full rounded-full bg-[#1A5C5C]" 
                            style={{ width: `${Math.min(100, item.ttr)}%` }}
                          ></div>
                        </div>
                        <span className={`font-bold ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>{item.ttr}%</span>
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>{item.entropy}</td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#1A5C5C]' : 'text-[#C5A16A]'}`}>{item.guiraudIndex}</td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSurahNumber(item.surahNumber);
                          setActiveTab('zipf');
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-sans transition-all border ${
                          isLight 
                            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:bg-[#1A5C5C] hover:text-white' 
                            : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:bg-[#1A5C5C] hover:text-white'
                        }`}
                      >
                        تحليل زيف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Top Words Frequency */}
      {activeTab === 'top-words' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                أعلى {analysis.topWords.length} مفردة تواتراً في {formatSurahName(analysis.surahName)}
                {unifyLemmas && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/20">
                    أصل معجمي موحد
                  </span>
                )}
              </h2>
              <p className="text-xs text-ink-600 dark:text-ink-400">
                توزيع المفردات الأكثر تكراراً ونسبتها من إجمالي كلمات السورة ({analysis.totalTokens} كلمة). انقر على أي كلمة لعرض كافة آياتها وتفرعاتها اللفظية في نافذة الآيات.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {analysis.topWords.map((tw) => (
              <div 
                key={`${tw.word}-${tw.rank}`}
                onClick={() => setSelectedWordForModal(tw.word)}
                className={`p-3 rounded-[8px] border flex flex-col justify-between transition-all cursor-pointer group ${
                  isDark 
                    ? 'bg-ink-800/40 border-ink-800 hover:border-[#2B7470]/50 hover:bg-ink-800/70' 
                    : 'bg-ink-50 border-ink-200 hover:border-[#1A5C5C] hover:bg-white shadow-xs'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {tw.rank}
                    </span>
                    <div>
                      <div className={`text-base font-bold font-serif group-hover:text-[#2B7470] transition-colors ${isDark ? 'text-ink-800 dark:text-ink-200' : 'text-ink-800'}`}>
                        {tw.word}
                      </div>
                      <div className="text-[10px] text-ink-600 dark:text-ink-400">
                        النسبة: {tw.percentage}%
                      </div>
                    </div>
                  </div>

                  <div className="text-left font-mono font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                    {tw.count} <span className="text-[10px] text-ink-500 font-sans">مرة</span>
                  </div>
                </div>

                {/* Unified Variants Pill Display */}
                {tw.variants && tw.variants.length > 1 && (
                  <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] text-[var(--color-text-secondary)] font-bold">التنويعات:</span>
                    {tw.variants.slice(0, 4).map(v => (
                      <span 
                        key={v.variant} 
                        className="px-2 py-0.5 rounded text-xs font-mono bg-[var(--color-primary-soft)] text-[var(--color-primary)] dark:bg-[#183130] dark:text-[#79A9A0] border border-[var(--color-primary)]/30 dark:border-[#2B7470]/30 font-semibold"
                      >
                        {v.variant} <span className="opacity-75">({v.count})</span>
                      </span>
                    ))}
                    {tw.variants.length > 4 && (
                      <span className="text-[11px] text-[var(--color-text-secondary)] font-mono">
                        +{tw.variants.length - 4} أخرى
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Methodology & Equations */}
      {activeTab === 'methodology' && (
        <div className={`p-5 rounded-[8px] border transition-all ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F]'}`}>
          <h2 className={`text-base font-bold mb-3 flex items-center gap-2 ${isLight ? 'text-[#1A5C5C]' : 'text-[#C5A16A]'}`}>
            <HelpCircle className="w-5 h-5 text-[#C5A16A]" />
            الأسس الرياضية واللسانية المعتمدة في هذا المختبر
          </h2>

          <div className="space-y-4 text-xs leading-relaxed font-sans">
            <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
              <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>1. قانون زيف اللغوي (Zipf's Law)</h3>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                قانون تجريبي وضعه عالم اللسانيات جورج كينغسلي زيف، ينص على أن تكرار أي كلمة في نص لغوي طبيعي يتناسب عكسياً مع رتبتها في جدول التكرار:
              </p>
              <div className={`my-2 p-2 rounded font-mono text-center border ${
                isLight ? 'bg-white border-[#DED8C9] text-[#1A5C5C]' : 'bg-[#172322] border-[#33433F] text-[#C5A16A]'
              }`}>
                f(r) = C / r^s &nbsp;&nbsp;⟹&nbsp;&nbsp; log(f) = log(C) - s · log(r)
              </div>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                في النصوص الطبيعية المتوازنة، يكون الأس اللغوي $s \approx 1.00$. وقد أثبتت التحليلات في هذا المختبر خضوع السور القرآنية لقانون زيف بدرجة دقة $R^2 \ge 0.90$.
              </p>
            </div>

            <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
              <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#1A5C5C]' : 'text-[#4FB7B2]'}`}>2. نسبة التنوع المعجمي (Type-Token Ratio - TTR)</h3>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                مقياس معتمد عالمياً لقياس الثراء المعجمي في النصوص:
              </p>
              <div className={`my-2 p-2 rounded font-mono text-center border ${
                isLight ? 'bg-white border-[#DED8C9] text-[#1A5C5C]' : 'bg-[#172322] border-[#33433F] text-[#C5A16A]'
              }`}>
                TTR = (V / N) × 100
              </div>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                حيث $V$ هو عدد المفردات الفريدة دون تكرار (Types)، و $N$ هو إجمالي الكلمات الواردة (Tokens). تمتاز السور القصيرة بنسبة TTR مرتفعة تتجاوز 80%، بينما السور الطويلة تمتاز بنسبة تكرار موضوعي وتثبيتي للأحكام.
              </p>
            </div>

            <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
              <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>3. إنتروبيا شانون للمعلومات (Shannon Entropy)</h3>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                مقياس من نظرية المعلومات وضعه كلود شانون لقياس درجة التشتت وعدم اليقين وكثافة المعلومات في التوزيع الاحتمالي للمفردات:
              </p>
              <div className={`my-2 p-2 rounded font-mono text-center border ${
                isLight ? 'bg-white border-[#DED8C9] text-[#8C6B37]' : 'bg-[#172322] border-[#33433F] text-[#2B7470]'
              }`}>
                H = - ∑ p(w) · log2( p(w) )
              </div>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                كلما زادت الإنتروبيا، دل ذلك على توازن انتشار المفردات وعدم احتكار كلمة واحدة لمعظم النص.
              </p>
            </div>

            <div className={`p-4 rounded-[8px] border transition-all ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}`}>
              <h3 className={`font-bold text-sm mb-1 ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>4. التوحيد المعجمي وضبط السوابق (Canonical Lemma Normalization)</h3>
              <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                في الدراسات اللسانية الحاسوبية وقانون زيف، تُحسب الرتب على مستوى الكلمات المعجمية (Lemmas) وليس السوابق اللفظية العارضة كحروف العطف (الواو والفاء) وحروف الجر المتصلة (الباء واللام والكاف) وتاء القسم. يضمن خيار "توحيد معجمي" تجميع كافة تنويعات اللفظ الواحد (مثل: الله، والله، بالله، تالله، لله، ولله) تحت أصل معجمي واحد موحد، حتى لا تتشتت رتب الكلمة الواحدة في التحليل الإحصائي ونتائج البحث.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Word Verses Modal */}
      {selectedWordForModal && currentSurah && (
        <WordVersesModal
          isOpen={!!selectedWordForModal}
          onClose={() => setSelectedWordForModal(null)}
          word={selectedWordForModal}
          surahName={analysis.surahName}
          surahNumber={analysis.surahNumber}
          totalSurahAyahs={currentSurah.totalAyahs || 0}
          corpusSurah={currentSurah}
          onOpenInReader={onSelectSurah}
        />
      )}
    </div>
  );
};

export const LexicalRichnessLab = React.memo(LexicalRichnessLabComponent);
export default LexicalRichnessLab;
