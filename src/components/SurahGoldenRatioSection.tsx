import React, { useState } from 'react';
import {
  Sparkles,
  Hash,
  BookOpen,
  Type,
  Copy,
  Check,
  BookMarked,
  Layers,
  ChevronDown,
  ChevronUp,
  Cpu,
  ShieldCheck,
  Sliders
} from 'lucide-react';
import { SurahData } from '../types';
import { GoldenRatioMetrics } from '../utils/goldenRatio';
import { formatSurahName, cleanArabicLetters } from '../utils/arabic';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { analyzeTextWithStandard, getTerminalCategories } from '../utils/statisticalStandardsEngine';

interface SurahGoldenRatioSectionProps {
  surah: SurahData;
  goldenMetrics: GoldenRatioMetrics;
  isLight: boolean;
  onOpenInReader?: (surahNumber: number) => void;
  activeProfile?: StatisticalStandardProfile;
}

export type GoldenFocalLevel = 'ayah' | 'word' | 'char';

export const SurahGoldenRatioSection: React.FC<SurahGoldenRatioSectionProps> = ({
  surah,
  goldenMetrics,
  isLight,
  onOpenInReader,
  activeProfile: propActiveProfile
}) => {
  const { activeProfile: contextActiveProfile } = useStatisticalStandards();
  const activeProfile = propActiveProfile || contextActiveProfile;

  // Focal level: which golden element to spotlight (Ayah, Word, or Unit/Letter)
  const [focalLevel, setFocalLevel] = useState<GoldenFocalLevel>('word');
  // Script type: Uthmani vs Simple
  const [scriptType, setScriptType] = useState<'uthmani' | 'simple'>('uthmani');
  // Font size
  const [fontSizeClass, setFontSizeClass] = useState<'sm' | 'md' | 'lg'>('md');
  // Collapsible advanced math details
  const [showAdvancedDetails, setShowAdvancedDetails] = useState<boolean>(false);
  // Copy feedback
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(id);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const {
    goldenAyahDetail,
    goldenWordDetail,
    goldenCharDetail,
    goldenSectionPercentage,
    harmonicAlignmentScore,
    phi,
    profileName,
    profileHash,
    categoryCount
  } = goldenMetrics;

  const fontSizes = {
    sm: 'text-base leading-[2.2] sm:leading-[2.5]',
    md: 'text-xl leading-[2.3] sm:leading-[2.6]',
    lg: 'text-2xl leading-[2.4] sm:leading-[2.8]'
  };

  const terminalCategoryCount = categoryCount || getTerminalCategories(activeProfile).length;

  const getScriptText = (uthmani?: string, simple?: string) =>
    scriptType === 'simple' ? (simple || uthmani || '') : (uthmani || simple || '');

  const fallbackAyahDetail = goldenAyahDetail ? {
    ...goldenAyahDetail,
    charCount: analyzeTextWithStandard(
      getScriptText(goldenAyahDetail.textUthmani, goldenAyahDetail.textSimple),
      activeProfile
    ).totalUnits
  } : goldenAyahDetail;

  // Determine active verse context based on chosen focal level
  const activeVerseDetail = focalLevel === 'ayah'
    ? fallbackAyahDetail
    : focalLevel === 'word'
    ? (goldenWordDetail ? {
        ayahNumber: goldenWordDetail.ayahNumber,
        numberInQuran: goldenWordDetail.numberInQuran,
        textUthmani: goldenWordDetail.hostAyahTextUthmani,
        textSimple: goldenWordDetail.hostAyahTextSimple,
        wordCount: goldenWordDetail.totalWordsInAyah,
        charCount: analyzeTextWithStandard(
          getScriptText(goldenWordDetail.hostAyahTextUthmani, goldenWordDetail.hostAyahTextSimple),
          activeProfile
        ).totalUnits,
        positionPercentage: goldenWordDetail.positionPercentage
      } : fallbackAyahDetail)
    : (goldenCharDetail ? {
        ayahNumber: goldenCharDetail.ayahNumber,
        numberInQuran: goldenCharDetail.numberInQuran,
        textUthmani: goldenCharDetail.hostAyahTextUthmani,
        textSimple: goldenCharDetail.hostAyahTextSimple,
        wordCount: goldenCharDetail.totalWordsInAyah,
        charCount: analyzeTextWithStandard(
          getScriptText(goldenCharDetail.hostAyahTextUthmani, goldenCharDetail.hostAyahTextSimple),
          activeProfile
        ).totalUnits,
        positionPercentage: goldenCharDetail.positionPercentage
      } : fallbackAyahDetail);

  // Tokens for host verse
  const hostWords = scriptType === 'uthmani'
    ? (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.hostAyahWordsUthmani : goldenWordDetail?.hostAyahWordsUthmani || [])
    : (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.hostAyahWordsSimple : goldenWordDetail?.hostAyahWordsSimple || []);

  const targetTokenIndex = scriptType === 'uthmani'
    ? (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.uthTokenIndexInAyah : goldenWordDetail?.uthTokenIndexInAyah)
    : (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.simTokenIndexInAyah : goldenWordDetail?.simTokenIndexInAyah);

  const targetWordText = scriptType === 'uthmani'
    ? (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.wordTextUthmani : goldenWordDetail?.wordTextUthmani)
    : (focalLevel === 'char' && goldenCharDetail ? goldenCharDetail.wordTextSimple : goldenWordDetail?.wordTextSimple);

  // Harmony color tag
  const harmonyBadgeClass = harmonicAlignmentScore >= 88
    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
    : harmonicAlignmentScore >= 70
    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
    : 'bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30';

  return (
    <div className="space-y-4 text-right font-sans max-w-full" dir="rtl">
      
      {/* 1. Header: Title, Description & Active Statistical Standard Banner */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-all ${
        isLight 
          ? 'bg-[#FAF8F2] border-[#DED8C9] shadow-xs' 
          : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[6px] bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-400 font-bold text-xl shrink-0 shadow-inner">
              φ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-lg font-bold text-ink-900 dark:text-ink-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  النسبة الذهبية والاتزان
                </h4>
                <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-mono font-bold">
                  φ ≈ {phi} (61.8%)
                </span>
              </div>
              <p className="text-xs text-ink-600 dark:text-ink-400 mt-1">
                تحديد موضع نقطة القطع الذهبي في {formatSurahName(surah.name)} وقياس اتزانها الهندسي عبر الآيات والألفاظ والوحدات الإحصائية.
              </p>
            </div>
          </div>

          {/* Active Standard Pill */}
          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end">
            <div className={`px-3 py-1.5 rounded-[6px] border text-xs flex items-center gap-2 ${
              isLight ? 'bg-white border-[#DED8C9] text-ink-800' : 'bg-black/30 border-[#33433F] text-ink-200'
            }`}>
              <Cpu className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <div className="flex flex-col text-right">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-ink-500 dark:text-ink-400">المعيار الإحصائي النشط:</span>
                  <span className="font-bold text-teal-700 dark:text-teal-300 text-xs">
                    {profileName || activeProfile.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-ink-500 dark:text-ink-400 font-mono">
                  <span>{terminalCategoryCount} فئة</span>
                  <span>•</span>
                  <span>{goldenMetrics.totalChars.toLocaleString()} وحدة بالسورة</span>
                  <span className="opacity-60" title={`Profile Hash: ${profileHash}`}>#{profileHash.slice(0, 6)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Global Alignment & Benchmarks Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 text-xs">
          <div className="p-2.5 rounded-[6px] bg-black/5 dark:bg-black/20 border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] text-ink-500 dark:text-ink-400 block">التوافق الهارموني العام:</span>
            <span className={`text-sm font-bold font-mono inline-block px-1.5 py-0.5 rounded mt-0.5 border ${harmonyBadgeClass}`}>
              {harmonicAlignmentScore}% ({goldenMetrics.harmonyLevel})
            </span>
          </div>
          <div className="p-2.5 rounded-[6px] bg-black/5 dark:bg-black/20 border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] text-ink-500 dark:text-ink-400 block">اتساق الآيات مع φ:</span>
            <span className="text-sm font-bold font-mono text-amber-700 dark:text-amber-400">
              {goldenMetrics.ayahsPhiConvergencePct}%
            </span>
            <span className="text-[10px] text-ink-500 dark:text-ink-400 mr-1">(Δ {goldenMetrics.deltaPhiAyahs})</span>
          </div>
          <div className="p-2.5 rounded-[6px] bg-black/5 dark:bg-black/20 border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] text-ink-500 dark:text-ink-400 block">اتساق الكلمات مع φ:</span>
            <span className="text-sm font-bold font-mono text-teal-700 dark:text-teal-400">
              {goldenMetrics.wordsPhiConvergencePct}%
            </span>
            <span className="text-[10px] text-ink-500 dark:text-ink-400 mr-1">(Δ {goldenMetrics.deltaPhiWords})</span>
          </div>
          <div className="p-2.5 rounded-[6px] bg-black/5 dark:bg-black/20 border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] text-ink-500 dark:text-ink-400 block">اتساق الوحدات مع φ:</span>
            <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400">
              {goldenMetrics.charsPhiConvergencePct}%
            </span>
            <span className="text-[10px] text-ink-500 dark:text-ink-400 mr-1">(Δ {goldenMetrics.deltaPhiChars})</span>
          </div>
        </div>
      </div>

      {/* 2. Visual Proportional Bar (مسطرة القطع الذهبي الموحدة الهادئة) */}
      <div className={`p-3.5 rounded-[8px] border space-y-2 ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-ink-800 dark:text-ink-200 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            مسار التموضع الذهبي في السورة (القطع عند {goldenSectionPercentage}%):
          </span>
          <div className="flex items-center gap-3 text-[11px] text-ink-600 dark:text-ink-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              الآية #{goldenMetrics.goldenAyahNumber}
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-teal-500"></span>
              الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString()}
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Minimal Proportional Track */}
        <div className="relative pt-4 pb-1" dir="rtl">
          <div className="h-3 w-full rounded-full overflow-hidden flex border border-[#DED8C9] dark:border-[#33433F] p-0.5 bg-ink-200 dark:bg-black/50">
            {/* Major Part (61.8%) */}
            <div 
              className="h-full bg-gradient-to-l from-amber-500 via-teal-500 to-emerald-600 rounded-r-full shadow-inner transition-all duration-300"
              style={{ width: `${goldenSectionPercentage}%` }}
            />
            {/* Minor Part (38.2%) */}
            <div 
              className="h-full bg-ink-300/60 dark:bg-ink-800/60 rounded-l-full transition-all duration-300"
              style={{ width: `${100 - goldenSectionPercentage}%` }}
            />
          </div>

          {/* Marker at 61.8% */}
          <div 
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center select-none"
            style={{ right: `${goldenSectionPercentage}%` }}
          >
            <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/40">
              61.8%
            </span>
            <div className="w-0.5 h-2 bg-amber-500"></div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-ink-500 dark:text-ink-400 px-1 mt-1">
            <span>البداية (آية 1)</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400">القسم الأكبر: {goldenSectionPercentage}% | القسم المتمم: {(100 - goldenSectionPercentage).toFixed(1)}%</span>
            <span>الخاتمة (آية {surah.totalAyahs})</span>
          </div>
        </div>
      </div>

      {/* 3. Three Focal Cards (آية القطع • كلمة القطع • وحدة/حرف القطع) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        
        {/* Card 1: Golden Ayah */}
        <button
          type="button"
          onClick={() => setFocalLevel('ayah')}
          className={`p-3.5 rounded-[8px] border text-right transition-all flex flex-col justify-between gap-2 cursor-pointer ${
            focalLevel === 'ayah'
              ? isLight
                ? 'bg-amber-500/15 border-amber-400 text-amber-950 shadow-xs ring-2 ring-amber-400/40'
                : 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-md ring-2 ring-amber-400/50'
              : isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-ink-800 hover:border-amber-400/60'
                : 'bg-[#172322] border-[#33433F] text-ink-200 hover:border-amber-400/60'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              آية القطع الذهبي
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono font-bold">
              {goldenMetrics.ayahsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold text-amber-800 dark:text-amber-300">
              الآية #{goldenMetrics.goldenAyahNumber}
            </div>
            <div className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
              من أصل {surah.totalAyahs} آية بالسورة ({goldenSectionPercentage}%)
            </div>
          </div>
          <div className="text-[10px] text-ink-500 dark:text-ink-400 border-t border-amber-500/20 pt-1.5 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.ayahRatio}</span>
            <span>المتمم: {surah.totalAyahs - goldenMetrics.goldenAyahNumber} آية</span>
          </div>
        </button>

        {/* Card 2: Golden Word */}
        <button
          type="button"
          onClick={() => setFocalLevel('word')}
          className={`p-3.5 rounded-[8px] border text-right transition-all flex flex-col justify-between gap-2 cursor-pointer ${
            focalLevel === 'word'
              ? isLight
                ? 'bg-teal-500/15 border-teal-400 text-teal-950 shadow-xs ring-2 ring-teal-400/40'
                : 'bg-teal-500/20 border-teal-400 text-teal-200 shadow-md ring-2 ring-teal-400/50'
              : isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-ink-800 hover:border-teal-400/60'
                : 'bg-[#172322] border-[#33433F] text-ink-200 hover:border-teal-400/60'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              كلمة القطع الذهبي
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-800 dark:text-teal-300 font-mono font-bold">
              {goldenMetrics.wordsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold text-teal-800 dark:text-teal-300 truncate">
              {goldenWordDetail?.wordTextUthmani ? `«${goldenWordDetail.wordTextUthmani}»` : `الكلمة #${goldenMetrics.goldenWordNumber}`}
            </div>
            <div className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
              الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString()} (في الآية #{goldenWordDetail?.ayahNumber || '-'})
            </div>
          </div>
          <div className="text-[10px] text-ink-500 dark:text-ink-400 border-t border-teal-500/20 pt-1.5 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.wordRatio}</span>
            <span>المتمم: {(goldenMetrics.totalWords - goldenMetrics.goldenWordNumber).toLocaleString()} كلمة</span>
          </div>
        </button>

        {/* Card 3: Golden Unit / Character */}
        <button
          type="button"
          onClick={() => setFocalLevel('char')}
          className={`p-3.5 rounded-[8px] border text-right transition-all flex flex-col justify-between gap-2 cursor-pointer ${
            focalLevel === 'char'
              ? isLight
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-950 shadow-xs ring-2 ring-emerald-400/40'
                : 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-md ring-2 ring-emerald-400/50'
              : isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9] text-ink-800 hover:border-emerald-400/60'
                : 'bg-[#172322] border-[#33433F] text-ink-200 hover:border-emerald-400/60'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              وحدة القطع الإحصائية
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-mono font-bold">
              {goldenMetrics.charsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <span>{goldenCharDetail?.char ? `«${goldenCharDetail.char}»` : `#${goldenMetrics.goldenCharIndex}`}</span>
              <span className="text-xs font-normal opacity-80">({goldenCharDetail?.charName || 'وحدة'})</span>
            </div>
            <div className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
              الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString()} (في الآية #{goldenCharDetail?.ayahNumber || '-'})
            </div>
          </div>
          <div className="text-[10px] text-ink-500 dark:text-ink-400 border-t border-emerald-500/20 pt-1.5 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.charRatio}</span>
            <span>المتمم: {(goldenMetrics.totalChars - goldenMetrics.goldenCharIndex).toLocaleString()} وحدة</span>
          </div>
        </button>

      </div>

      {/* 4. Unified Interactive Quranic Verse Viewer (عرض تفاعلي موحد بلا تكرار) */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-all ${
        isLight 
          ? 'bg-[#FAF8F2] border-[#DED8C9] shadow-xs' 
          : 'bg-[#172322] border-[#33433F]'
      }`}>
        {/* Toolbar & Context Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${
              focalLevel === 'ayah' ? 'bg-amber-500' : focalLevel === 'word' ? 'bg-teal-500' : 'bg-emerald-500'
            }`}></span>
            <h5 className="text-base font-bold text-ink-900 dark:text-ink-100 flex items-center gap-2">
              {focalLevel === 'ayah' && (
                <span>الآية الحاضنة للقطع الذهبي كاملة (الآية #{goldenMetrics.goldenAyahNumber})</span>
              )}
              {focalLevel === 'word' && (
                <span>الآية الحاضنة للكلمة الذهبية (الكلمة #{goldenWordDetail?.globalWordIndex.toLocaleString()} في الآية #{goldenWordDetail?.ayahNumber})</span>
              )}
              {focalLevel === 'char' && (
                <span>الآية الحاضنة لوحدة القطع الذهبي (الوحدة #{goldenCharDetail?.globalCharIndex.toLocaleString()} في الآية #{goldenCharDetail?.ayahNumber})</span>
              )}
            </h5>
          </div>

          {/* Unified Controls: Script, Font Size, Copy, Open Reader */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* Script Selector */}
            <div className={`flex items-center rounded-lg p-0.5 border text-xs ${
              isLight ? 'bg-ink-100 border-ink-300' : 'bg-black/30 border-ink-800'
            }`}>
              <button
                type="button"
                onClick={() => setScriptType('uthmani')}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                  scriptType === 'uthmani'
                    ? isLight ? 'bg-white text-ink-900 shadow-xs' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-ink-600 dark:text-ink-400 hover:text-ink-900'
                }`}
              >
                عثماني
              </button>
              <button
                type="button"
                onClick={() => setScriptType('simple')}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                  scriptType === 'simple'
                    ? isLight ? 'bg-white text-ink-900 shadow-xs' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-ink-600 dark:text-ink-400 hover:text-ink-900'
                }`}
              >
                إملائي
              </button>
            </div>

            {/* Font Size */}
            <div className={`flex items-center rounded-lg p-0.5 border text-xs ${
              isLight ? 'bg-ink-100 border-ink-300' : 'bg-black/30 border-ink-800'
            }`}>
              {(['sm', 'md', 'lg'] as const).map(sz => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSizeClass(sz)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    fontSizeClass === sz
                      ? isLight ? 'bg-white text-ink-900 shadow-xs' : 'bg-ink-800 text-teal-400'
                      : 'text-ink-600 dark:text-ink-400 hover:text-ink-900'
                  }`}
                  title={`حجم الخط: ${sz}`}
                >
                  {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            {/* Copy Button */}
            <button
              type="button"
              onClick={() => {
                const textToCopy = focalLevel === 'char' && goldenCharDetail
                  ? goldenCharDetail.char
                  : focalLevel === 'word' && goldenWordDetail
                  ? (scriptType === 'uthmani' ? goldenWordDetail.wordTextUthmani : goldenWordDetail.wordTextSimple)
                  : (activeVerseDetail ? (scriptType === 'uthmani' ? activeVerseDetail.textUthmani : activeVerseDetail.textSimple) : '');
                handleCopy(textToCopy, 'unified');
              }}
              className="p-1.5 rounded-lg border border-[#DED8C9] dark:border-[#33433F] text-ink-600 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100 transition-colors"
              title="نسخ العنصر النشط"
            >
              {copiedText === 'unified' ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            {/* Open in Reader */}
            {onOpenInReader && (
              <button
                type="button"
                onClick={() => onOpenInReader(surah.number)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1A5C5C] hover:bg-[#236e6e] text-white flex items-center gap-1 transition-colors"
                title="فتح في المصحف الشريف"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>المصحف</span>
              </button>
            )}
          </div>
        </div>

        {/* Verse Display Area */}
        <div 
          className={`quran-ayah-container w-full max-w-full p-4 sm:p-6 rounded-[6px] border text-center font-quran ${fontSizes[fontSizeClass]} select-text shadow-inner ${
            isLight 
              ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]' 
              : 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
          }`}
          dir="rtl"
        >
          <span className="opacity-60 select-none">« </span>
          
          {/* If viewing whole Ayah or words are empty: render plain verse */}
          {focalLevel === 'ayah' || hostWords.length === 0 ? (
            <span className="transition-colors">
              {scriptType === 'uthmani' ? activeVerseDetail?.textUthmani : activeVerseDetail?.textSimple}
            </span>
          ) : (
            // Render word-by-word with spotlighting
            hostWords.map((token, idx) => {
              const cleanToken = cleanArabicLetters(token);
              const isWaqf = cleanToken.length === 0;
              let isTarget = idx === targetTokenIndex;
              if (!isTarget && targetWordText) {
                isTarget = cleanToken === cleanArabicLetters(targetWordText);
              }

              if (isTarget) {
                if (focalLevel === 'word') {
                  return (
                    <React.Fragment key={idx}>
                      {idx > 0 && ' '}
                      <span 
                        className="inline-block px-2 py-0.5 rounded-[4px] font-bold bg-teal-500/20 border-2 border-teal-500 text-teal-800 dark:text-teal-300 ring-2 ring-teal-500/30 shadow-sm"
                        title={`الكلمة الذهبية #${goldenWordDetail?.globalWordIndex}`}
                      >
                        {token}
                      </span>
                    </React.Fragment>
                  );
                }

                if (focalLevel === 'char' && goldenCharDetail) {
                  return (
                    <React.Fragment key={idx}>
                      {idx > 0 && ' '}
                      <span 
                        className="inline-block px-2 py-0.5 rounded-[4px] font-bold bg-emerald-500/20 border-2 border-emerald-500 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-500/30 shadow-sm"
                        title={`الكلمة الحاضنة للوحدة الذهبية «${goldenCharDetail.char}»`}
                      >
                        {token}
                      </span>
                    </React.Fragment>
                  );
                }
              }

              if (isWaqf) {
                return (
                  <React.Fragment key={idx}>
                    {idx > 0 && ' '}
                    <span className="text-amber-500/90 text-sm font-sans mx-0.5 inline-block select-none" title="علامة وقف">
                      {token}
                    </span>
                  </React.Fragment>
                );
              }

              return (
                <React.Fragment key={idx}>
                  {idx > 0 && ' '}
                  <span className="transition-colors">{token}</span>
                </React.Fragment>
              );
            })
          )}

          <span className="opacity-60 select-none"> »</span>
          {' '}
          <span className="inline-block mr-1 font-mono text-sm font-bold text-amber-700 dark:text-amber-400 select-none">
            ﴿{activeVerseDetail?.ayahNumber || goldenMetrics.goldenAyahNumber}﴾
          </span>
        </div>

        {/* Char Annotation Banner (when focal level is char) */}
        {focalLevel === 'char' && goldenCharDetail && (
          <div className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[6px] border text-xs mt-3 ${
            isLight ? 'bg-emerald-50/60 border-emerald-300 text-emerald-950' : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
          }`}>
            <div className="flex items-center gap-2">
              <span className="font-bold">وحدة القطع الذهبي الإحصائية:</span>
              <span className="px-2 py-0.5 rounded-[4px] bg-emerald-500/20 border border-emerald-500 font-heading text-lg font-bold text-emerald-800 dark:text-emerald-200">
                «{goldenCharDetail.char}»
              </span>
              <span className="font-semibold">فئة: ({goldenCharDetail.charName})</span>
            </div>
            <div className="text-[11px] font-mono text-ink-600 dark:text-ink-400">
              الوحدة رقم <strong>{goldenCharDetail.charIndexInWord}</strong> من أصل {goldenCharDetail.totalCharsInWord} وحدات في كلمة «{goldenCharDetail.wordTextUthmani}»
            </div>
          </div>
        )}

        {/* Concise Footer Context */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600 dark:text-ink-400 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] mt-3">
          <div className="flex flex-wrap items-center gap-3">
            <span>الآية رقم <strong>#{activeVerseDetail?.ayahNumber}</strong></span>
            <span>•</span>
            <span>ترتيبها في المصحف <strong>#{activeVerseDetail?.numberInQuran}</strong></span>
            <span>•</span>
            <span>موقعها النسبي: <strong>{activeVerseDetail?.positionPercentage}%</strong> من مسار السورة</span>
            {activeVerseDetail?.wordCount !== undefined && (
              <>
                <span>•</span>
                <span><strong>{activeVerseDetail.wordCount.toLocaleString()}</strong> كلمة</span>
              </>
            )}
            {activeVerseDetail?.charCount !== undefined && (
              <>
                <span>•</span>
                <span><strong>{activeVerseDetail.charCount.toLocaleString()}</strong> وحدة إحصائية</span>
              </>
            )}
          </div>
          <div className="text-[11px] font-mono">
            {activeProfile.name} • {terminalCategoryCount} فئة
          </div>
        </div>
      </div>

      {/* 5. Collapsible Advanced Mathematical & Statistical Details (تفاصيل النتائج القابلة للطي) */}
      <div className={`rounded-[8px] border transition-all ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <button
          type="button"
          onClick={() => setShowAdvancedDetails(!showAdvancedDetails)}
          className="w-full p-3.5 flex items-center justify-between text-xs font-bold text-ink-800 dark:text-ink-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>عرض التفاصيل الإحصائية والرياضية المتقدمة لقطوع السورة الثلاثة</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-ink-500 dark:text-ink-400 font-normal">
              {showAdvancedDetails ? 'إخفاء التفاصيل' : 'فتح الجدول الإحصائي'}
            </span>
            {showAdvancedDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {showAdvancedDetails && (
          <div className="p-4 pt-0 border-t border-[#DED8C9] dark:border-[#33433F] space-y-4 text-xs">
            {/* Mathematical Comparison Table */}
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-right text-xs">
                <thead className="text-[10px] text-ink-500 dark:text-ink-400 uppercase border-b border-[#DED8C9] dark:border-[#33433F]">
                  <tr>
                    <th className="p-2.5">المستوى الإحصائي</th>
                    <th className="p-2.5">إجمالي العدد</th>
                    <th className="p-2.5">نقطة القطع (A)</th>
                    <th className="p-2.5">المتمم (B)</th>
                    <th className="p-2.5">النسبة A/B</th>
                    <th className="p-2.5">الانحراف عن φ</th>
                    <th className="p-2.5">درجة الاتساق</th>
                    <th className="p-2.5">الموضع القرآني</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60 text-ink-700 dark:text-ink-300 text-[11px]">
                  {/* Ayahs */}
                  <tr className="hover:bg-amber-500/5 transition-colors">
                    <td className="p-2.5 font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <Hash className="w-3.5 h-3.5" />
                      الآيات
                    </td>
                    <td className="p-2.5 font-mono">{surah.totalAyahs}</td>
                    <td className="p-2.5 font-bold font-mono">الآية #{goldenMetrics.goldenAyahNumber}</td>
                    <td className="p-2.5 font-mono">{surah.totalAyahs - goldenMetrics.goldenAyahNumber}</td>
                    <td className="p-2.5 font-mono font-bold text-amber-700 dark:text-amber-300">{goldenMetrics.ayahRatio}</td>
                    <td className="p-2.5 font-mono text-emerald-700 dark:text-emerald-400">{goldenMetrics.deltaPhiAyahs}</td>
                    <td className="p-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold font-mono">
                        {goldenMetrics.ayahsPhiConvergencePct}%
                      </span>
                    </td>
                    <td className="p-2.5 truncate max-w-[180px]">
                      الآية #{goldenMetrics.goldenAyahNumber}
                    </td>
                  </tr>

                  {/* Words */}
                  <tr className="hover:bg-teal-500/5 transition-colors">
                    <td className="p-2.5 font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      الكلمات
                    </td>
                    <td className="p-2.5 font-mono">{goldenMetrics.totalWords.toLocaleString()}</td>
                    <td className="p-2.5 font-bold font-mono">الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString()}</td>
                    <td className="p-2.5 font-mono">{(goldenMetrics.totalWords - goldenMetrics.goldenWordNumber).toLocaleString()}</td>
                    <td className="p-2.5 font-mono font-bold text-teal-700 dark:text-teal-300">{goldenMetrics.wordRatio}</td>
                    <td className="p-2.5 font-mono text-emerald-700 dark:text-emerald-400">{goldenMetrics.deltaPhiWords}</td>
                    <td className="p-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-800 dark:text-teal-300 font-bold font-mono">
                        {goldenMetrics.wordsPhiConvergencePct}%
                      </span>
                    </td>
                    <td className="p-2.5 truncate max-w-[180px]">
                      {goldenWordDetail?.wordTextUthmani ? `«${goldenWordDetail.wordTextUthmani}» (آية ${goldenWordDetail.ayahNumber})` : '-'}
                    </td>
                  </tr>

                  {/* Units / Characters */}
                  <tr className="hover:bg-emerald-500/5 transition-colors">
                    <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <Type className="w-3.5 h-3.5" />
                      الوحدات الإحصائية (الحروف)
                    </td>
                    <td className="p-2.5 font-mono">{goldenMetrics.totalChars.toLocaleString()}</td>
                    <td className="p-2.5 font-bold font-mono">الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString()}</td>
                    <td className="p-2.5 font-mono">{(goldenMetrics.totalChars - goldenMetrics.goldenCharIndex).toLocaleString()}</td>
                    <td className="p-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-300">{goldenMetrics.charRatio}</td>
                    <td className="p-2.5 font-mono text-emerald-700 dark:text-emerald-400">{goldenMetrics.deltaPhiChars}</td>
                    <td className="p-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-bold font-mono">
                        {goldenMetrics.charsPhiConvergencePct}%
                      </span>
                    </td>
                    <td className="p-2.5 truncate max-w-[180px]">
                      {goldenCharDetail?.char ? `«${goldenCharDetail.char}» في «${goldenCharDetail.wordTextUthmani}» (آية ${goldenCharDetail.ayahNumber})` : '-'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Scientific Provenance Note */}
            <div className={`p-3 rounded-[6px] border text-[11px] leading-relaxed ${
              isLight ? 'bg-white border-[#DED8C9] text-ink-700' : 'bg-black/20 border-[#33433F] text-ink-300'
            }`}>
              <div className="flex items-center gap-1.5 font-bold text-ink-900 dark:text-ink-100 mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>الربط المنهجي بالمعيار الإحصائي النشط:</span>
              </div>
              <p>
                تم استخراج إجمالي الوحدات الإحصائية ({goldenMetrics.totalChars.toLocaleString()} وحدة) وفئات الحروف بناءً على قواعد <strong>«{activeProfile.name}»</strong> المعتمد في المشروع.
                عند تبديل المعيار الإحصائي من شريط الأدوات العلوي، يُعاد فرز وتحليل المتن القرآني للسورة فورياً وفق قواعد الدمج والتجريد والفصل المحددة للمعيار المختار.
              </p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};

export default SurahGoldenRatioSection;
