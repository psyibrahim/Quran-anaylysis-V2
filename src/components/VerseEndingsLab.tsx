import React, { useState, useMemo } from 'react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import {
  analyzeSurahVerseEndings,
  analyzeCorpusVerseEndings,
  SurahVerseEndingsAnalysis
} from '../utils/verseEndings';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { RhymeVersesModal } from './RhymeVersesModal';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import {
  Music,
  Search,
  Sparkles,
  BarChart3,
  List,
  Layers,
  Info,
  TrendingUp,
  Volume2,
  Eye,
  BookOpen,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';

interface VerseEndingsLabProps {
  onSelectSurah?: (surahNumber: number) => void;
  onOpenInReader?: (surahNumber: number) => void;
}

const VerseEndingsLabComponent: React.FC<VerseEndingsLabProps> = ({
  onOpenInReader
}) => {
  const { corpus, surahs, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();

  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [activeSubTab, setActiveSubTab] = useState<'ribbon' | 'distribution' | 'corpus-index' | 'atlas'>('ribbon');
  const [atlasFilter, setAtlasFilter] = useState<'all' | 'monorhyme' | 'birhyme' | 'multirhyme'>('all');
  const [atlasSearch, setAtlasSearch] = useState<string>('');
  const [atlasSort, setAtlasSort] = useState<'surah' | 'dominant_pct' | 'uniformity' | 'ayahs'>('surah');

  // Corpus-wide independent index state
  const [corpusSearch, setCorpusSearch] = useState<string>('');
  const [corpusSort, setCorpusSort] = useState<'count_desc' | 'count_asc' | 'pattern_asc'>('count_desc');

  // Interactive Rhyme Verses Modal State
  const [rhymeModal, setRhymeModal] = useState<{
    isOpen: boolean;
    rhymeTitle: string;
    rhymeValue: string;
    rhymeType: 'letter' | 'pattern' | 'ending';
    scope: 'surah' | 'corpus';
    surahNumber: number;
    surahName?: string;
    expectedCount?: number;
    expectedPercentage?: number;
  }>({
    isOpen: false,
    rhymeTitle: '',
    rhymeValue: '',
    rhymeType: 'pattern',
    scope: 'surah',
    surahNumber: 1
  });

  const openRhymeModal = (
    rhymeTitle: string,
    rhymeValue: string,
    rhymeType: 'letter' | 'pattern' | 'ending',
    surahNumber: number,
    surahName?: string,
    expectedCount?: number,
    expectedPercentage?: number,
    scope: 'surah' | 'corpus' = 'surah'
  ) => {
    setRhymeModal({
      isOpen: true,
      rhymeTitle,
      rhymeValue,
      rhymeType,
      scope,
      surahNumber,
      surahName,
      expectedCount,
      expectedPercentage
    });
  };

  // Selected surah corpus (strictly from active Mushaf)
  const currentSurahCorpus = useMemo(() => {
    return corpus.find(c => c.number === selectedSurahNumber) || corpus[0];
  }, [corpus, selectedSurahNumber]);

  // Current surah endings analysis
  const analysis: SurahVerseEndingsAnalysis = useMemo(() => {
    if (!currentSurahCorpus) {
      return {
        surahNumber: 1,
        surahName: 'الفاتحة',
        totalVerses: 7,
        totalClassified: 7,
        totalUnclassified: 0,
        unclassifiedAyahs: [],
        percentagesSum: 100,
        dominantEnding: 'ـين',
        dominantEndingPercentage: 57.1,
        dominantLetter: 'ن',
        dominantLetterName: 'نون',
        dominantPercentage: 57.1,
        uniformityScore: 51,
        rhymeType: 'birhyme',
        rhymeTypeLabel: 'ثنائية الفاصلة (ـين و ـيم)',
        exactEndings: [],
        letterFrequencies: [],
        shiftPoints: [],
        verseEndings: []
      };
    }
    return analyzeSurahVerseEndings(currentSurahCorpus);
  }, [currentSurahCorpus]);

  // Full-corpus independent endings analysis (respects Hafs vs Warsh separately)
  const corpusAnalysis = useMemo(() => {
    return analyzeCorpusVerseEndings(corpus);
  }, [corpus]);

  const filteredCorpusCategories = useMemo(() => {
    const q = corpusSearch.trim();
    const list = corpusAnalysis.categories.filter(cat => {
      if (!q) return true;
      return cat.pattern.includes(q);
    });

    const sorted = [...list];
    if (corpusSort === 'count_desc') {
      sorted.sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern, 'ar'));
    } else if (corpusSort === 'count_asc') {
      sorted.sort((a, b) => a.count - b.count || a.pattern.localeCompare(b.pattern, 'ar'));
    } else if (corpusSort === 'pattern_asc') {
      sorted.sort((a, b) => a.pattern.localeCompare(b.pattern, 'ar'));
    }
    return sorted;
  }, [corpusAnalysis.categories, corpusSearch, corpusSort]);

  // Global Quran Atlas analysis for all 114 surahs
  const globalAtlas = useMemo(() => {
    return corpus.map(s => analyzeSurahVerseEndings(s));
  }, [corpus]);

  // Atlas global summary stats based on independent endings
  const atlasStats = useMemo(() => {
    const total = globalAtlas.length;
    const monorhymeCount = globalAtlas.filter(s => s.rhymeType === 'monorhyme').length;
    const birhymeCount = globalAtlas.filter(s => s.rhymeType === 'birhyme').length;
    const multirhymeCount = globalAtlas.filter(s => s.rhymeType === 'multirhyme').length;

    const endingSurahCounts: Record<string, number> = {};
    globalAtlas.forEach(s => {
      endingSurahCounts[s.dominantEnding] = (endingSurahCounts[s.dominantEnding] || 0) + 1;
    });
    const sortedDominant = Object.entries(endingSurahCounts).sort((a, b) => b[1] - a[1]);
    const topEnding = sortedDominant[0] ? sortedDominant[0][0] : 'ـون';
    const topEndingCount = sortedDominant[0] ? sortedDominant[0][1] : 0;

    return {
      total,
      monorhymeCount,
      birhymeCount,
      multirhymeCount,
      topEnding,
      topEndingCount
    };
  }, [globalAtlas]);

  const atlasSearchParsed = useMemo(() => parseSearchQuery(atlasSearch), [atlasSearch]);

  const filteredAtlas = useMemo(() => {
    if (atlasSearch.trim() && atlasSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    const ortho = { mode: 'orthographic' as const };
    const list = globalAtlas.filter(item => {
      const matchSearch = atlasSearch.trim() === '' ||
        engine.isTextMatch(item.surahName, atlasSearch, ortho) ||
        item.dominantEnding.includes(atlasSearch.trim()) ||
        engine.isTextMatch(item.dominantLetter, atlasSearch, ortho) ||
        atlasSearchParsed.terms.some(t => item.surahNumber.toString() === t);

      const matchFilter = atlasFilter === 'all' || item.rhymeType === atlasFilter;
      return matchSearch && matchFilter;
    });

    const sorted = [...list];
    if (atlasSort === 'surah') {
      sorted.sort((a, b) => a.surahNumber - b.surahNumber);
    } else if (atlasSort === 'dominant_pct') {
      sorted.sort((a, b) => b.dominantEndingPercentage - a.dominantEndingPercentage);
    } else if (atlasSort === 'uniformity') {
      sorted.sort((a, b) => b.uniformityScore - a.uniformityScore);
    } else if (atlasSort === 'ayahs') {
      sorted.sort((a, b) => b.totalVerses - a.totalVerses);
    }
    return sorted;
  }, [globalAtlas, atlasSearch, atlasSearchParsed, atlasFilter, atlasSort]);

  const isDark = theme === 'dark';
  const mushafLabel = activeMushaf === 'madani'
    ? 'مصحف ورش (العد المدني — 6,214 آية)'
    : 'مصحف حفص (العد الكوفي — 6,236 آية)';

  return (
    <div className="w-full space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div
        className="p-5 rounded-[8px] border transition-all shadow-xs"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text-primary)'
        }}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 border border-[#1A5C5C]/30 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5">
              <Music className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  مختبر فواصل الآيات والتصنيف البنيوي المستقل
                </h1>
                <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-mono border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                  تصنيف بنيوي مستقل
                </span>
                <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-mono border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
                  {mushafLabel}
                </span>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1 leading-relaxed">
                تصنيف إحصائي دقيق ومستقل لكل نمط من أنماط فواصل الآيات القرآنية (مثل: ـون، ـين، ـان، ـيم، ـوم، ـيَهْ، ـهم، ـكم) دون دمج أو إسقاط، مع فصل كامل بين روايتي حفص وورش.
              </p>
            </div>
          </div>

          {/* Quick Surah Selector & Tool Guide */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0 justify-start xl:justify-end">
            <ToolGuideButton
              toolId="verse-endings"
              label="دليل الأداة"
              size="md"
              variant="outline"
              tooltipText="دليل وشرح مختبر فواصل الآيات"
            />
            <div className="flex items-center gap-1.5 min-w-0">
              <label className="text-xs font-medium text-[#7B8885] dark:text-[#7D8C87] shrink-0">السورة:</label>
              <select
                value={selectedSurahNumber}
                onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
                aria-label="اختر السورة لتحليل فواصل الآيات"
                className="px-3 py-1.5 rounded-[6px] text-sm font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer transition-colors max-w-[220px] sm:max-w-[260px] truncate"
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Top 4 KPI Metric Cards for Current Surah */}
        <div className="grid grid-cols-2 sm:grid-cols-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))] gap-3 mt-5">
          {/* Dominant Independent Pattern */}
          <div
            onClick={() => {
              if (analysis.dominantEnding && analysis.dominantEnding !== '-') {
                openRhymeModal(
                  analysis.dominantEnding,
                  analysis.dominantEnding,
                  'pattern',
                  analysis.surahNumber,
                  analysis.surahName,
                  analysis.exactEndings[0]?.count,
                  analysis.dominantEndingPercentage,
                  'surah'
                );
              }
            }}
            className="p-3.5 rounded-[8px] border transition-all cursor-pointer hover:border-emerald-500/60 hover:shadow-xs group"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
            title="انقر لعرض آيات نمط الفاصلة السائد"
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>نمط الفاصلة السائد</span>
              <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 group-hover:underline">
                {analysis.dominantEnding}
              </span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 ml-auto">
                {analysis.dominantEndingPercentage}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans-arabic opacity-80 group-hover:opacity-100 flex items-center gap-1">
              <Eye className="w-3 h-3" />
              <span>عرض {analysis.exactEndings[0]?.count || 0} آية</span>
            </div>
          </div>

          {/* Uniformity Score */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>مؤشر التجانس البنيوي</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {analysis.uniformityScore}%
              </span>
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {analysis.uniformityScore >= 80 ? 'عالي التجانس' : analysis.uniformityScore >= 50 ? 'متوسط' : 'متنوع'}
              </span>
            </div>
            <div className="mt-1 text-[10px] font-mono" style={{ color: 'var(--color-text-muted)' }}>
              {analysis.exactEndings.length} نمط مستقل في السورة
            </div>
          </div>

          {/* Rhyme Cadence Type */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>طبيعة الفاصلة</span>
              <TrendingUp className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-teal-400" />
            </div>
            <div className="mt-1">
              <div className="text-sm font-bold text-[#1A5C5C] dark:text-teal-400 truncate">
                {analysis.rhymeType === 'monorhyme' ? 'أحادية الفاصلة' : analysis.rhymeType === 'birhyme' ? 'ثنائية الفاصلة' : 'متعددة الأنماط'}
              </div>
              <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {analysis.rhymeTypeLabel}
              </div>
            </div>
          </div>

          {/* Shift Points & Statistical Accounting */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>التحولات والحفظ العددي</span>
              <Layers className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {analysis.shiftPoints.length}
              </span>
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                نقطة تحول
              </span>
            </div>
            <div className="mt-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
              مصنّف {analysis.totalClassified}/{analysis.totalVerses} • غير مصنف {analysis.totalUnclassified}
            </div>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="flex items-center gap-2 flex-wrap mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
          <button
            onClick={() => setActiveSubTab('ribbon')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'ribbon'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            شريط الآيات والأنماط ({analysis.totalVerses})
          </button>
          <button
            onClick={() => setActiveSubTab('distribution')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'distribution'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            توزيع الأنماط المستقلة في السورة ({analysis.exactEndings.length})
          </button>
          <button
            onClick={() => setActiveSubTab('corpus-index')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'corpus-index'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            فهرس المصحف الشامل ({corpusAnalysis.totalCategories} فئة)
          </button>
          <button
            onClick={() => setActiveSubTab('atlas')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'atlas'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            أطلس فواصل السور الـ 114
          </button>
        </div>
      </div>

      {/* Sub-tab 1: Ribbon & Verse by Verse Details */}
      {activeSubTab === 'ribbon' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-all ${
          isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'
        }`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span>مسار الفواصل المستقلة في {formatSurahName(analysis.surahName)}</span>
                <span className="text-xs text-ink-400">({analysis.totalVerses} آية)</span>
              </h2>
              <p className="text-xs text-ink-400 mt-0.5">
                عرض كل آية بنمط فاصلتها المستقل (دون دمج الأنماط المختلفة)، مع إمكانية النقر لاستعراض الآيات المطابقة.
              </p>
            </div>

            {/* Interactive Independent Patterns Legend (all patterns, zero hiding) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {analysis.exactEndings.map(ef => (
                <button
                  key={ef.ending}
                  type="button"
                  onClick={() => openRhymeModal(
                    ef.ending,
                    ef.ending,
                    'pattern',
                    analysis.surahNumber,
                    analysis.surahName,
                    ef.count,
                    ef.percentage,
                    'surah'
                  )}
                  className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border font-mono cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-2xs ${
                    isDark ? 'bg-ink-800/50 hover:bg-ink-700/60 border-ink-700/50 text-ink-200' : 'bg-[#FAF7EE] hover:bg-[#F3EFE3] border-[#DED8C9] text-ink-800'
                  }`}
                  title={`انقر لعرض آيات النمط «${ef.ending}» (${ef.count} آية)`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ef.color }}></span>
                  <span className="font-bold">{ef.ending}</span>
                  <span className="text-xs font-semibold" style={{ color: ef.color }}>{ef.percentage}%</span>
                  <span className="text-[10px] text-ink-400">({ef.count})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Verse Endings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[600px] overflow-y-auto pr-1">
            {analysis.verseEndings.map((ve) => {
              const isDominant = ve.pattern === analysis.dominantEnding;
              return (
                <div
                  key={ve.verseNumber}
                  onClick={() => {
                    const ef = analysis.exactEndings.find(e => e.ending === ve.pattern);
                    openRhymeModal(
                      ve.pattern,
                      ve.pattern,
                      'pattern',
                      analysis.surahNumber,
                      analysis.surahName,
                      ef?.count,
                      ef?.percentage,
                      'surah'
                    );
                  }}
                  className={`p-2.5 rounded-[8px] border flex items-center justify-between gap-3 transition-all cursor-pointer group ${
                    isDark
                      ? 'bg-ink-800/40 border-ink-800 hover:border-[#79A9A0]/60 hover:bg-ink-800/80'
                      : 'bg-[#FCFAF5] border-[#DED8C9]/80 hover:bg-[#F4F9F7] hover:border-[#1A5C5C]/50'
                  }`}
                  title={`انقر لعرض آيات السورة المنتهية بالنمط «${ve.pattern}»`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#2B7470] border border-[#1A5C5C]/20 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {ve.verseNumber}
                    </span>
                    <div className="min-w-0 truncate">
                      <div className="text-sm font-semibold truncate font-serif group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                        ... {ve.lastWord}
                      </div>
                      <div className="text-[10px] text-ink-400 flex items-center gap-1.5">
                        <span>الضبط: {ve.harakah}</span>
                        <span>•</span>
                        <span>الروي: {ve.rhymeLetter}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono flex items-center justify-center min-w-[38px] transition-transform group-hover:scale-105 shadow-2xs ${
                        isDominant
                          ? (isDark ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60' : 'bg-[#1A5C5C] text-white border border-[#1A5C5C] font-extrabold')
                          : (isDark ? 'bg-ink-800 text-ink-300 border border-ink-700' : 'bg-[#FAF7EE] text-[#53605E] border border-[#DED8C9]')
                      }`}
                    >
                      {ve.pattern}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {analysis.shiftPoints.length > 0 && (
            <div className="mt-4 p-3 rounded-[8px] bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
              <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                تحولات نمط الفاصلة عند الآيات: {analysis.shiftPoints.map(p => `[الآية ${p.verseNumber}: من ${p.fromEnding} إلى ${p.toEnding}]`).join('، ')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Distribution & Independent Patterns Table (No Merging Families!) */}
      {activeSubTab === 'distribution' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* BarChart of Independent Patterns */}
          <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9]'}`}>
            <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
              تكرار أنماط الفواصل المستقلة في {formatSurahName(analysis.surahName)}
            </h2>
            <p className="text-xs text-ink-400 mb-4">
              التكرار الدقيق لكل نمط مستقل من إجمالي {analysis.totalVerses} آية دون دمج أو إسقاط.
            </p>

            <div className="h-[280px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.exactEndings} margin={{ top: 10, right: 10, left: -20, bottom: 24 }}>
                  <XAxis dataKey="ending" stroke="#6F7F7B" fontSize={11} tickLine={false} />
                  <YAxis stroke="#6F7F7B" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#172322' : '#FBF9F2',
                      borderColor: isDark ? '#33433F' : '#DED8C9',
                      borderRadius: '8px',
                      fontSize: 'var(--font-small-base)',
                      direction: 'rtl',
                      color: isDark ? '#F4F0E7' : '#0F1419'
                    }}
                    formatter={(val: any) => [`${val} آية`, 'التكرار']}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {analysis.exactEndings.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Secondary Consonant Layer */}
            <div className="mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
              <div className="text-xs font-bold mb-2 text-[#53605E] dark:text-[#B7C1BC]">
                طبقة ثانوية مساعدة: الحرف الأخير (حرف الروي) في السورة
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {analysis.letterFrequencies.map(lf => (
                  <button
                    key={lf.letter}
                    type="button"
                    onClick={() => openRhymeModal(
                      `حرف الروي: ${lf.letter} (${lf.letterName})`,
                      lf.letter,
                      'letter',
                      analysis.surahNumber,
                      analysis.surahName,
                      lf.count,
                      lf.percentage,
                      'surah'
                    )}
                    className={`px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-[#121C1B] border-[#33433F] hover:border-[#79A9A0] text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#1A5C5C] text-[#0F1419]'
                    }`}
                  >
                    <span className="font-bold">{lf.letter}</span> ({lf.count} • {lf.percentage}%)
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Complete Independent Patterns List (Zero Threshold) */}
          <div className={`p-4 sm:p-5 rounded-[8px] border flex flex-col justify-between ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9]'}`}>
            <div>
              <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                جدول الفئات المستقلة المكتشفة في السورة
              </h2>
              <p className="text-xs text-ink-400 mb-4">
                يُظهر هذا الجدول كل فئة مستقلة بلا حد أدنى للتكرار (حتى الفئات ذات الآية الواحدة).
              </p>

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {analysis.exactEndings.map(ef => (
                  <div
                    key={ef.ending}
                    onClick={() => openRhymeModal(
                      ef.ending,
                      ef.ending,
                      'pattern',
                      analysis.surahNumber,
                      analysis.surahName,
                      ef.count,
                      ef.percentage,
                      'surah'
                    )}
                    className="space-y-1.5 p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer group"
                    title={`انقر لعرض آيات «${ef.ending}» (${ef.count} آية)`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold flex items-center gap-2 group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ef.color }}></span>
                        <span className="text-sm">{ef.ending}</span>
                        {ef.isUnclassified && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {ef.unclassifiedReason}
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[var(--color-text-secondary)] group-hover:font-bold">
                        {ef.count} آية ({ef.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${ef.percentage}%`, backgroundColor: ef.color }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mathematical Integrity Bar */}
            <div className="mt-4 p-3 rounded-[8px] bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] text-xs font-mono space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-primary)] font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  التحقق الرياضي للسورة:
                </span>
                <span>
                  مصنّف ({analysis.totalClassified}) + غير مصنف ({analysis.totalUnclassified}) = {analysis.totalVerses} آية
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] opacity-85">
                <span>مجموع النسب المئوية:</span>
                <span>{analysis.percentagesSum}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Full-Mushaf Independent Patterns Index */}
      {activeSubTab === 'corpus-index' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors space-y-4 ${
          !isDark ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span>فهرس أنماط الفواصل المستقلة في المصحف الكامل</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                  {filteredCorpusCategories.length} / {corpusAnalysis.totalCategories} فئة
                </span>
              </h2>
              <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                جميع الأنماط البنيوية المستخلصة من النص الفعلي للرواية النشطة ({mushafLabel}) بلا حد أدنى للتكرار.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <div className="relative">
                <input
                  type="text"
                  placeholder="ابحث بنمط (مثل: ـون، ـيَهْ، لين)..."
                  value={corpusSearch}
                  onChange={(e) => setCorpusSearch(e.target.value)}
                  className={`px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none font-sans-arabic transition-colors ${
                    !isDark
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                      : 'bg-[#101817] border-[#33433F] text-[#F4F0E7] placeholder-[#8B9B96] focus:border-[#79A9A0]'
                  }`}
                />
                <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2.5" />
              </div>

              <select
                value={corpusSort}
                onChange={(e) => setCorpusSort(e.target.value as any)}
                aria-label="ترتيب أنماط المصحف"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="count_desc">الأكثر تكراراً (تنازلي)</option>
                <option value="count_asc">الأقل تكراراً (تصاعدي)</option>
                <option value="pattern_asc">الترتيب الهجائي للنمط</option>
              </select>
            </div>
          </div>

          {/* Conservation & Integrity Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">إجمالي الآيات المصنّفة:</div>
              <div className="mt-1 text-lg font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {corpusAnalysis.totalClassified.toLocaleString('en-US')} / {corpusAnalysis.totalVerses.toLocaleString('en-US')}
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">فئة «غير مصنف»:</div>
              <div className={`mt-1 text-lg font-bold flex items-center gap-1.5 ${
                corpusAnalysis.totalUnclassified === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}>
                {corpusAnalysis.totalUnclassified === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                <span>{corpusAnalysis.totalUnclassified} آية</span>
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">الأنماط المستقلة المكتشفة:</div>
              <div className="mt-1 text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                {corpusAnalysis.totalCategories} نمط
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">مجموع النسب المئوية:</div>
              <div className="mt-1 text-lg font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {corpusAnalysis.percentagesSum}%
              </div>
            </div>
          </div>

          {/* All Patterns Table */}
          <div className={`overflow-x-auto max-h-[520px] overflow-y-auto border rounded-[6px] ${
            !isDark ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <table className="w-full text-right text-xs">
              <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                !isDark ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
              }`}>
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">نمط الفاصلة</th>
                  <th className="py-2.5 px-3">عدد الآيات</th>
                  <th className="py-2.5 px-3">النسبة المئوية</th>
                  <th className="py-2.5 px-3">عدد السور</th>
                  <th className="py-2.5 px-3">شواهد سريعة (سورة:آية)</th>
                  <th className="py-2.5 px-3 text-center">المواضع</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${!isDark ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {filteredCorpusCategories.map((cat, idx) => (
                  <tr
                    key={cat.pattern}
                    onClick={() => openRhymeModal(
                      cat.pattern,
                      cat.pattern,
                      'pattern',
                      0,
                      'المصحف الكامل',
                      cat.count,
                      cat.percentage,
                      'corpus'
                    )}
                    className={`transition-colors cursor-pointer ${
                      !isDark ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'
                    }`}
                  >
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-2 font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }}></span>
                        <span>{cat.pattern}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {cat.count.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                      {cat.percentage}%
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                      {cat.surahsCount}
                    </td>
                    <td className="py-2.5 px-3 font-sans-arabic text-[11px] text-[#53605E] dark:text-[#B7C1BC] max-w-[260px] truncate">
                      {cat.sampleOccurrences.slice(0, 3).map(o => `${formatSurahName(o.surahName)} (${o.surahNumber}:${o.verseNumber})`).join(' • ')}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openRhymeModal(
                            cat.pattern,
                            cat.pattern,
                            'pattern',
                            0,
                            'المصحف الكامل',
                            cat.count,
                            cat.percentage,
                            'corpus'
                          );
                        }}
                        className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-white dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                      >
                        عرض {cat.count} آية
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Quran 114 Surahs Atlas */}
      {activeSubTab === 'atlas' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors space-y-4 ${
          !isDark ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          {/* Atlas Header & Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span>أطلس فواصل القرآن الكريم كاملاً</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                  {filteredAtlas.length} سورة
                </span>
              </h2>
              <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                فهرس تحليلي للأنماط البنيوية السائدة ونسب التجانس عبر سور القرآن الـ 114 ({mushafLabel})
              </p>
            </div>

            {/* Filters Toolbar */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <div className="flex flex-col gap-1">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ابحث بسورة أو نمط..."
                    value={atlasSearch}
                    onChange={(e) => setAtlasSearch(e.target.value)}
                    className={`px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none font-sans-arabic transition-colors ${
                      !isDark
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                        : 'bg-[#101817] border-[#33433F] text-[#F4F0E7] placeholder-[#8B9B96] focus:border-[#79A9A0]'
                    }`}
                  />
                  <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2.5" />
                </div>
                {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                    {atlasSearchParsed.error}
                  </p>
                )}
              </div>

              <select
                value={atlasFilter}
                onChange={(e) => setAtlasFilter(e.target.value as any)}
                aria-label="تصفية فواصل السور حسب النمط"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="all">كل التصنيفات ({atlasStats.total})</option>
                <option value="monorhyme">أحادية الفاصلة ({atlasStats.monorhymeCount})</option>
                <option value="birhyme">ثنائية الفاصلة ({atlasStats.birhymeCount})</option>
                <option value="multirhyme">متعددة الأنماط ({atlasStats.multirhymeCount})</option>
              </select>

              <select
                value={atlasSort}
                onChange={(e) => setAtlasSort(e.target.value as any)}
                aria-label="ترتيب جدول الفواصل"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="surah">الترتيب المصحفي (1 ← 114)</option>
                <option value="dominant_pct">الأعلى نسبة هيمنة</option>
                <option value="uniformity">الأعلى تجانساً بنيوياً</option>
                <option value="ayahs">الأكثر آيات</option>
              </select>
            </div>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">إجمالي السور:</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {atlasStats.total}
                </span>
                <span className="text-[10px] text-[#7B8885] font-mono">سورة</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#1A5C5C] dark:text-[#79A9A0] font-bold">أحادية الفاصلة:</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {atlasStats.monorhymeCount}
                </span>
                <span className="text-[10px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono">سورة (≥85%)</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A] font-bold">ثنائية الفاصلة:</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                  {atlasStats.birhymeCount}
                </span>
                <span className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-mono">سورة</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">النمط الأكثر هيمنة:</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono text-[#1A5C5C] dark:text-[#79A9A0]">
                  «{atlasStats.topEnding}»
                </span>
                <span className="text-[10px] text-[#7B8885] font-mono tabular-nums">
                  سائد في {atlasStats.topEndingCount} سورة
                </span>
              </div>
            </div>
          </div>

          {/* Surahs Table */}
          <div className={`overflow-x-auto max-h-[500px] overflow-y-auto border rounded-[6px] ${
            !isDark ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <table className="w-full text-right text-xs">
              <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                !isDark ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
              }`}>
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">السورة</th>
                  <th className="py-2.5 px-3">عدد الآيات</th>
                  <th className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0]">النمط السائد</th>
                  <th className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0]">نسبة الهيمنة</th>
                  <th className="py-2.5 px-3">عدد الأنماط</th>
                  <th className="py-2.5 px-3">التجانس البنيوي</th>
                  <th className="py-2.5 px-3">التصنيف</th>
                  <th className="py-2.5 px-3 text-center">الإجراء</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${!isDark ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {filteredAtlas.map((item) => (
                  <tr
                    key={item.surahNumber}
                    className={`transition-colors cursor-pointer ${
                      item.surahNumber === selectedSurahNumber
                        ? !isDark ? 'bg-[#1A5C5C]/10 border-r-2 border-r-[#1A5C5C]' : 'bg-[#2B7470]/20 border-r-2 border-r-[#79A9A0]'
                        : !isDark ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'
                    }`}
                    onClick={() => {
                      setSelectedSurahNumber(item.surahNumber);
                      setActiveSubTab('ribbon');
                    }}
                  >
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.surahNumber}</td>
                    <td className="py-2.5 px-3 font-serif font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(item.surahName)}
                    </td>
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.totalVerses}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openRhymeModal(
                            item.dominantEnding,
                            item.dominantEnding,
                            'pattern',
                            item.surahNumber,
                            item.surahName,
                            item.exactEndings[0]?.count,
                            item.dominantEndingPercentage,
                            'surah'
                          );
                        }}
                        className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C] hover:text-white text-[#1A5C5C] dark:text-[#79A9A0] font-bold border border-[#1A5C5C]/25 text-xs font-mono transition-all cursor-pointer shadow-2xs"
                        title={`عرض آيات نمط «${item.dominantEnding}» في ${formatSurahName(item.surahName)}`}
                      >
                        {item.dominantEnding}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0] font-bold tabular-nums">
                      {item.dominantEndingPercentage}%
                    </td>
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">
                      {item.exactEndings.length}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full bg-[#DED8C9] dark:bg-[#33433F] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1A5C5C] dark:bg-[#2B7470] transition-all"
                            style={{ width: `${item.uniformityScore}%` }}
                          ></div>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] font-semibold">
                          {item.uniformityScore}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-sans-arabic text-xs">
                      {item.rhymeType === 'monorhyme' ? (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[10px] font-bold">
                          أحادية صريحة
                        </span>
                      ) : item.rhymeType === 'birhyme' ? (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 text-[10px] font-bold">
                          ثنائية الفاصلة
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885] dark:text-[#8B9B96] border border-[#DED8C9] dark:border-[#33433F] text-[10px]">
                          متعددة الأنماط
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSurahNumber(item.surahNumber);
                          setActiveSubTab('ribbon');
                        }}
                        className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-white dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                      >
                        تحليل الفواصل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dedicated Interactive Rhyme Verses Modal */}
      <RhymeVersesModal
        isOpen={rhymeModal.isOpen}
        onClose={() => setRhymeModal(prev => ({ ...prev, isOpen: false }))}
        rhymeTitle={rhymeModal.rhymeTitle}
        rhymeValue={rhymeModal.rhymeValue}
        rhymeType={rhymeModal.rhymeType}
        scope={rhymeModal.scope}
        surahNumber={rhymeModal.surahNumber}
        surahName={rhymeModal.surahName}
        expectedCount={rhymeModal.expectedCount}
        expectedPercentage={rhymeModal.expectedPercentage}
        onOpenInReader={onOpenInReader}
      />
    </div>
  );
};

export const VerseEndingsLab = React.memo(VerseEndingsLabComponent);
export default VerseEndingsLab;
