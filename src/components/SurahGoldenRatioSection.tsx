import React, { useState } from 'react';
import {
  Hash,
  BookOpen,
  Type,
  Copy,
  Check,
  BookMarked,
  ChevronDown,
  ChevronUp,
  Sliders
} from 'lucide-react';
import { SurahData } from '../types';
import { GoldenRatioMetrics } from '../utils/goldenRatio';
import { formatSurahName, cleanArabicLetters } from '../utils/arabic';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { analyzeTextWithStandard, getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import { ResearchButton } from './ui/ResearchButton';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';

interface SurahGoldenRatioSectionProps {
  surah: SurahData;
  goldenMetrics: GoldenRatioMetrics;
  isLight: boolean;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  activeProfile?: StatisticalStandardProfile;
}

export type GoldenFocalLevel = 'ayah' | 'word' | 'char';

export const SurahGoldenRatioSection: React.FC<SurahGoldenRatioSectionProps> = ({
  surah,
  goldenMetrics,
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

  return (
    <div className="space-y-4 text-right font-sans-arabic max-w-full" dir="rtl">
      {/* 1. Header & Global Alignment Summary */}
      <ResearchCard withCorners padding="md" className="space-y-4">
        <SectionHeader
          title="النسبة الذهبية والاتزان"
          badge={`φ ≈ ${phi} (61.8%)`}
          subtitle={`تحديد موضع نقطة القطع الذهبي في ${formatSurahName(surah.name)} وقياس اتزانها الهندسي عبر الآيات والألفاظ والوحدات الإحصائية`}
          className="mb-0"
        />

        {/* Global Alignment & Benchmarks Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-[6px] bg-[#E8F1EF] dark:bg-[#163331] border border-[#1A5C5C]/25 dark:border-[#2B7470]/40">
            <div className="text-[11px] font-sans-arabic font-semibold text-[#1A5C5C] dark:text-[#79A9A0]">
              التوافق الهارموني العام
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {harmonicAlignmentScore}%
            </div>
            <div className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              {goldenMetrics.harmonyLevel}
            </div>
          </div>

          <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
            <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
              اتساق الآيات مع φ
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
              {goldenMetrics.ayahsPhiConvergencePct}%
            </div>
            <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
              Δ {goldenMetrics.deltaPhiAyahs}
            </div>
          </div>

          <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
            <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
              اتساق الكلمات مع φ
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
              {goldenMetrics.wordsPhiConvergencePct}%
            </div>
            <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
              Δ {goldenMetrics.deltaPhiWords}
            </div>
          </div>

          <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F]">
            <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
              اتساق الوحدات مع φ
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {goldenMetrics.charsPhiConvergencePct}%
            </div>
            <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
              Δ {goldenMetrics.deltaPhiChars}
            </div>
          </div>
        </div>
      </ResearchCard>

      {/* 2. Visual Proportional Bar */}
      <ResearchCard padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
            مسار التموضع الذهبي في السورة (القطع عند {goldenSectionPercentage}%)
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
            <span>الآية #{goldenMetrics.goldenAyahNumber}</span>
            <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
            <span>الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString('en-US')}</span>
            <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
            <span>الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString('en-US')}</span>
          </div>
        </div>

        <div className="relative pt-5 pb-1" dir="rtl">
          <div className="h-2.5 w-full rounded-[4px] overflow-hidden flex border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B]">
            {/* Major Part (61.8%) */}
            <div
              className="h-full bg-[#1A5C5C] dark:bg-[#2B7470] transition-all duration-300"
              style={{ width: `${goldenSectionPercentage}%` }}
            />
            {/* Minor Part (38.2%) */}
            <div
              className="h-full bg-[#DED8C9]/70 dark:bg-[#23302D] transition-all duration-300"
              style={{ width: `${100 - goldenSectionPercentage}%` }}
            />
          </div>

          {/* Cut Marker at 61.8% */}
          <div
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center select-none pointer-events-none"
            style={{ right: `${goldenSectionPercentage}%` }}
          >
            <span className="text-[10px] font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
              61.8%
            </span>
            <div className="w-0.5 h-3 bg-[#B8935F] dark:bg-[#C5A16A]" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-1.5">
            <span>البداية (آية 1)</span>
            <span className="font-mono tabular-nums font-semibold text-[#8C6B37] dark:text-[#C5A16A]">
              القسم الأكبر {goldenSectionPercentage}% · القسم المتمم {(100 - goldenSectionPercentage).toFixed(1)}%
            </span>
            <span>الخاتمة (آية {surah.totalAyahs})</span>
          </div>
        </div>
      </ResearchCard>

      {/* 3. Three Focal Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Card 1: Golden Ayah */}
        <button
          type="button"
          onClick={() => setFocalLevel('ayah')}
          className={`p-3.5 rounded-[8px] border text-right transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
            focalLevel === 'ayah'
              ? 'bg-[#E8F1EF] dark:bg-[#163331] border-[#1A5C5C] dark:border-[#2B7470]'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
          }`}
        >
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
              <span>آية القطع الذهبي</span>
            </span>
            <span className="text-[11px] font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
              {goldenMetrics.ayahsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
              الآية #{goldenMetrics.goldenAyahNumber}
            </div>
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              من أصل {surah.totalAyahs} آية ({goldenSectionPercentage}%)
            </div>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] border-t border-[#DED8C9] dark:border-[#33433F] pt-2 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.ayahRatio}</span>
            <span>المتمم: {surah.totalAyahs - goldenMetrics.goldenAyahNumber} آية</span>
          </div>
        </button>

        {/* Card 2: Golden Word */}
        <button
          type="button"
          onClick={() => setFocalLevel('word')}
          className={`p-3.5 rounded-[8px] border text-right transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
            focalLevel === 'word'
              ? 'bg-[#E8F1EF] dark:bg-[#163331] border-[#1A5C5C] dark:border-[#2B7470]'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
          }`}
        >
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>كلمة القطع الذهبي</span>
            </span>
            <span className="text-[11px] font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              {goldenMetrics.wordsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] truncate">
              {goldenWordDetail?.wordTextUthmani ? goldenWordDetail.wordTextUthmani : `الكلمة #${goldenMetrics.goldenWordNumber}`}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString('en-US')} · الآية #{goldenWordDetail?.ayahNumber || '-'}
            </div>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] border-t border-[#DED8C9] dark:border-[#33433F] pt-2 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.wordRatio}</span>
            <span>المتمم: {(goldenMetrics.totalWords - goldenMetrics.goldenWordNumber).toLocaleString('en-US')} كلمة</span>
          </div>
        </button>

        {/* Card 3: Golden Unit / Character */}
        <button
          type="button"
          onClick={() => setFocalLevel('char')}
          className={`p-3.5 rounded-[8px] border text-right transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
            focalLevel === 'char'
              ? 'bg-[#E8F1EF] dark:bg-[#163331] border-[#1A5C5C] dark:border-[#2B7470]'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
          }`}
        >
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
              <span>وحدة القطع الإحصائية</span>
            </span>
            <span className="text-[11px] font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
              {goldenMetrics.charsPhiConvergencePct}% توافق
            </span>
          </div>
          <div>
            <div className="text-base font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
              <span>{goldenCharDetail?.char || `#${goldenMetrics.goldenCharIndex}`}</span>
              <span className="text-xs font-sans-arabic font-normal text-[#53605E] dark:text-[#B7C1BC]">
                ({goldenCharDetail?.charName || 'وحدة'})
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString('en-US')} · الآية #{goldenCharDetail?.ayahNumber || '-'}
            </div>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] border-t border-[#DED8C9] dark:border-[#33433F] pt-2 w-full flex items-center justify-between">
            <span>نسبة A/B: {goldenMetrics.charRatio}</span>
            <span>المتمم: {(goldenMetrics.totalChars - goldenMetrics.goldenCharIndex).toLocaleString('en-US')} وحدة</span>
          </div>
        </button>
      </div>

      {/* 4. Unified Interactive Quranic Verse Viewer */}
      <ResearchCard padding="md" className="space-y-4">
        {/* Toolbar & Context Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
          <h5 className="font-cat-large-body-lg-resp font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
            {focalLevel === 'ayah' && (
              <span>الآية الحاضنة للقطع الذهبي كاملة (الآية #{goldenMetrics.goldenAyahNumber})</span>
            )}
            {focalLevel === 'word' && (
              <span>الآية الحاضنة للكلمة الذهبية (الكلمة #{goldenWordDetail?.globalWordIndex.toLocaleString('en-US')} في الآية #{goldenWordDetail?.ayahNumber})</span>
            )}
            {focalLevel === 'char' && (
              <span>الآية الحاضنة لوحدة القطع الذهبي (الوحدة #{goldenCharDetail?.globalCharIndex.toLocaleString('en-US')} في الآية #{goldenCharDetail?.ayahNumber})</span>
            )}
          </h5>

          {/* Unified Controls: Script, Font Size, Copy, Open Reader */}
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
            <SegmentedControl
              size="sm"
              options={[
                { value: 'uthmani', label: 'عثماني' },
                { value: 'simple', label: 'إملائي' },
              ]}
              value={scriptType}
              onChange={setScriptType}
            />

            <SegmentedControl
              size="sm"
              options={[
                { value: 'sm', label: 'A-' },
                { value: 'md', label: 'A' },
                { value: 'lg', label: 'A+' },
              ]}
              value={fontSizeClass}
              onChange={setFontSizeClass}
            />

            <ResearchButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                const textToCopy = focalLevel === 'char' && goldenCharDetail
                  ? goldenCharDetail.char
                  : focalLevel === 'word' && goldenWordDetail
                  ? (scriptType === 'uthmani' ? goldenWordDetail.wordTextUthmani : goldenWordDetail.wordTextSimple)
                  : (activeVerseDetail ? (scriptType === 'uthmani' ? activeVerseDetail.textUthmani : activeVerseDetail.textSimple) : '');
                handleCopy(textToCopy, 'unified');
              }}
              title="نسخ العنصر النشط"
              icon={copiedText === 'unified'
                ? <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
                : <Copy className="w-3.5 h-3.5" />}
            >
              {copiedText === 'unified' ? 'نُسخ' : 'نسخ'}
            </ResearchButton>

            {onOpenInReader && (() => {
              const targetReaderVerse = activeVerseDetail?.ayahNumber ?? goldenMetrics.goldenAyahNumber;
              return (
                <ResearchButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onOpenInReader(surah.number, targetReaderVerse)}
                  title={`فتح الآية ${targetReaderVerse} في المصحف الشريف`}
                  icon={<BookMarked className="w-3.5 h-3.5" />}
                >
                  المصحف
                </ResearchButton>
              );
            })()}
          </div>
        </div>

        {/* Verse Display Area */}
        <div
          className={`quran-ayah-container w-full max-w-full p-4 sm:p-6 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-center font-quran ${fontSizes[fontSizeClass]} select-text`}
          dir="rtl"
        >
          {focalLevel === 'ayah' || hostWords.length === 0 ? (
            <span>
              {scriptType === 'uthmani' ? activeVerseDetail?.textUthmani : activeVerseDetail?.textSimple}
            </span>
          ) : (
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
                        className="inline-block px-2 py-0.5 rounded-[4px] font-bold bg-[#E8F1EF] dark:bg-[#163331] border border-[#1A5C5C] dark:border-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0]"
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
                        className="inline-block px-2 py-0.5 rounded-[4px] font-bold bg-[#F7F2E8] dark:bg-[#262118] border border-[#B8935F] dark:border-[#C5A16A] text-[#8C6B37] dark:text-[#C5A16A]"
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
                    <span className="text-[#8C6B37] dark:text-[#C5A16A] text-sm font-sans-arabic mx-0.5 inline-block select-none" title="علامة وقف">
                      {token}
                    </span>
                  </React.Fragment>
                );
              }

              return (
                <React.Fragment key={idx}>
                  {idx > 0 && ' '}
                  <span>{token}</span>
                </React.Fragment>
              );
            })
          )}
          <span className="inline-flex align-middle mr-2 select-none">
            <VerseNumberMedallion number={activeVerseDetail?.ayahNumber || goldenMetrics.goldenAyahNumber} />
          </span>
        </div>

        {/* Char Annotation Banner (when focal level is char) */}
        {focalLevel === 'char' && goldenCharDetail && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#24221B] text-xs text-[#0F1419] dark:text-[#F4F0E7]">
            <div className="flex items-center gap-2">
              <span className="font-bold">وحدة القطع الذهبي الإحصائية:</span>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#B8935F]/60 font-heading text-base font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {goldenCharDetail.char}
              </span>
              <span className="text-[#53605E] dark:text-[#B7C1BC]">({goldenCharDetail.charName})</span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
              الوحدة {goldenCharDetail.charIndexInWord} من {goldenCharDetail.totalCharsInWord} في كلمة «{goldenCharDetail.wordTextUthmani}»
            </div>
          </div>
        )}

        {/* Concise Footer Context */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>الآية رقم <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">#{activeVerseDetail?.ayahNumber}</strong></span>
            <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
            <span>ترتيبها في المصحف <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">#{activeVerseDetail?.numberInQuran}</strong></span>
            <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
            <span>الموضع النسبي <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{activeVerseDetail?.positionPercentage}%</strong></span>
            {activeVerseDetail?.wordCount !== undefined && (
              <>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span><strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{activeVerseDetail.wordCount.toLocaleString('en-US')} كلمة</strong></span>
              </>
            )}
            {activeVerseDetail?.charCount !== undefined && (
              <>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span><strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{activeVerseDetail.charCount.toLocaleString('en-US')} وحدة إحصائية</strong></span>
              </>
            )}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
            {activeProfile.name} · {terminalCategoryCount} فئة
          </div>
        </div>
      </ResearchCard>

      {/* 5. Collapsible Advanced Mathematical & Statistical Details */}
      <ResearchCard padding="none" className="overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvancedDetails(!showAdvancedDetails)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#192826] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A]" />
            <span>التفاصيل الإحصائية والرياضية المتقدمة لقطوع السورة الثلاثة</span>
          </div>
          <div className="flex items-center gap-2 text-[#53605E] dark:text-[#B7C1BC] font-normal">
            <span className="text-[11px]">
              {showAdvancedDetails ? 'إخفاء التفاصيل' : 'فتح الجدول الإحصائي'}
            </span>
            {showAdvancedDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {showAdvancedDetails && (
          <div className="border-t border-[#DED8C9] dark:border-[#33433F] overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] bg-[#F1ECE0] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">المستوى الإحصائي</th>
                  <th className="px-3 py-2.5 font-semibold">إجمالي العدد</th>
                  <th className="px-3 py-2.5 font-semibold">نقطة القطع (A)</th>
                  <th className="px-3 py-2.5 font-semibold">المتمم (B)</th>
                  <th className="px-3 py-2.5 font-semibold">النسبة A/B</th>
                  <th className="px-3 py-2.5 font-semibold">الانحراف عن φ</th>
                  <th className="px-3 py-2.5 font-semibold">درجة الاتساق</th>
                  <th className="px-3 py-2.5 font-semibold">الموضع القرآني</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] text-[11px]">
                {/* Ayahs */}
                <tr className="hover:bg-[#F7F4EA] dark:hover:bg-[#192826] transition-colors">
                  <td className="px-3 py-2.5 font-bold font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5" />
                    <span>الآيات</span>
                  </td>
                  <td className="px-3 py-2.5">{surah.totalAyahs}</td>
                  <td className="px-3 py-2.5 font-bold">الآية #{goldenMetrics.goldenAyahNumber}</td>
                  <td className="px-3 py-2.5">{surah.totalAyahs - goldenMetrics.goldenAyahNumber}</td>
                  <td className="px-3 py-2.5 font-bold text-[#8C6B37] dark:text-[#C5A16A]">{goldenMetrics.ayahRatio}</td>
                  <td className="px-3 py-2.5 text-[#53605E] dark:text-[#B7C1BC]">{goldenMetrics.deltaPhiAyahs}</td>
                  <td className="px-3 py-2.5 font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    {goldenMetrics.ayahsPhiConvergencePct}%
                  </td>
                  <td className="px-3 py-2.5 truncate max-w-[180px]">
                    الآية #{goldenMetrics.goldenAyahNumber}
                  </td>
                </tr>

                {/* Words */}
                <tr className="hover:bg-[#F7F4EA] dark:hover:bg-[#192826] transition-colors">
                  <td className="px-3 py-2.5 font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>الكلمات</span>
                  </td>
                  <td className="px-3 py-2.5">{goldenMetrics.totalWords.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5 font-bold">الكلمة #{goldenMetrics.goldenWordNumber.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5">{(goldenMetrics.totalWords - goldenMetrics.goldenWordNumber).toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5 font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{goldenMetrics.wordRatio}</td>
                  <td className="px-3 py-2.5 text-[#53605E] dark:text-[#B7C1BC]">{goldenMetrics.deltaPhiWords}</td>
                  <td className="px-3 py-2.5 font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    {goldenMetrics.wordsPhiConvergencePct}%
                  </td>
                  <td className="px-3 py-2.5 font-sans-arabic truncate max-w-[180px]">
                    {goldenWordDetail?.wordTextUthmani ? `${goldenWordDetail.wordTextUthmani} (آية ${goldenWordDetail.ayahNumber})` : '-'}
                  </td>
                </tr>

                {/* Units / Characters */}
                <tr className="hover:bg-[#F7F4EA] dark:hover:bg-[#192826] transition-colors">
                  <td className="px-3 py-2.5 font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
                    <span>الوحدات الإحصائية (الحروف)</span>
                  </td>
                  <td className="px-3 py-2.5">{goldenMetrics.totalChars.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5 font-bold">الوحدة #{goldenMetrics.goldenCharIndex.toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5">{(goldenMetrics.totalChars - goldenMetrics.goldenCharIndex).toLocaleString('en-US')}</td>
                  <td className="px-3 py-2.5 font-bold text-[#1A5C5C] dark:text-[#C5A16A]">{goldenMetrics.charRatio}</td>
                  <td className="px-3 py-2.5 text-[#53605E] dark:text-[#B7C1BC]">{goldenMetrics.deltaPhiChars}</td>
                  <td className="px-3 py-2.5 font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    {goldenMetrics.charsPhiConvergencePct}%
                  </td>
                  <td className="px-3 py-2.5 font-sans-arabic truncate max-w-[180px]">
                    {goldenCharDetail?.char ? `${goldenCharDetail.char} في ${goldenCharDetail.wordTextUthmani} (آية ${goldenCharDetail.ayahNumber})` : '-'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </ResearchCard>
    </div>
  );
};

export default SurahGoldenRatioSection;
