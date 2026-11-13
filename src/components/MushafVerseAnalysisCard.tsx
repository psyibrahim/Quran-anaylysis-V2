import React from 'react';
import { 
  ArrowRightLeft, 
  Sparkles, 
  Split, 
  GitMerge, 
  CheckCircle2, 
  X, 
  ChevronRight, 
  ChevronLeft,
  BookOpen
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AyahShiftInfo, WordTokenAnalysis } from '../utils/mushafVerseDiff';
import { QuranAyah } from '../types';

// Helper to count Arabic words
const countArabicWords = (text: string): number => {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(w => /[\u0621-\u064A\u0671\u0670]/.test(w)).length;
};

interface MushafVerseAnalysisCardProps {
  kufiAyahNum: number;
  kufiAyah?: QuranAyah;
  madaniAyahs: QuranAyah[];
  kufiShiftInfo?: AyahShiftInfo;
  kufiWordTokens?: WordTokenAnalysis[];
  madaniWordTokens?: WordTokenAnalysis[];
  onClose: () => void;
  onNextDiff: () => void;
  onPrevDiff: () => void;
  hasDivergences: boolean;
}

export const MushafVerseAnalysisCard: React.FC<MushafVerseAnalysisCardProps> = ({
  kufiAyahNum,
  kufiAyah,
  madaniAyahs,
  kufiShiftInfo,
  kufiWordTokens,
  madaniWordTokens,
  onClose,
  onNextDiff,
  onPrevDiff,
  hasDivergences
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  if (!kufiAyah || !kufiShiftInfo) return null;

  const kufiWordsCount = countArabicWords(kufiAyah.textUthmani);
  const madaniWordsCount = madaniAyahs.reduce((sum, a) => sum + countArabicWords(a.textUthmani), 0);

  // Extract distinct word differences
  const wordDiffPairs: { kufi: string; madani: string; type: string; explanation?: string }[] = [];
  if (kufiWordTokens) {
    kufiWordTokens.forEach(t => {
      if (t.type !== 'identical' && (t.type === 'lexical_diff' || t.type === 'reading_diff' || t.type === 'orthographic_diff')) {
        wordDiffPairs.push({
          kufi: t.clean || t.raw,
          madani: t.partner || '—',
          type: t.type === 'lexical_diff' 
            ? 'اختلاف رسم/حرف' 
            : t.type === 'reading_diff' 
              ? 'اختلاف قراءة/فرش' 
              : 'اختلاف ضبط عثماني',
          explanation: t.explanation
        });
      }
    });
  }

  // Type-specific badge
  const getTypeBadge = () => {
    switch (kufiShiftInfo.type) {
      case 'split':
        return {
          icon: <Split className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />,
          bg: 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/30',
          title: `انقسام فاصلة (تقابل الآيات المدنية: ${kufiShiftInfo.mappedNumbers.join('، ')})`
        };
      case 'merged':
        return {
          icon: <GitMerge className="w-3.5 h-3.5 text-[#2E6F7E] dark:text-[#68B6C7]" />,
          bg: 'bg-[#2E6F7E]/10 text-[#2E6F7E] dark:text-[#68B6C7] border-[#2E6F7E]/30',
          title: `دمج فواصل (ضمن الآية المدنية رقم ${kufiShiftInfo.mappedNumbers.join('، ')})`
        };
      case 'shifted':
        const sign = kufiShiftInfo.shiftOffset > 0 ? `+${kufiShiftInfo.shiftOffset}` : `${kufiShiftInfo.shiftOffset}`;
        return {
          icon: <ArrowRightLeft className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A]" />,
          bg: 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/40',
          title: `زحزحة في الترقيم (${sign}) تقابل آية ${kufiShiftInfo.mappedNumbers[0]} بالمدني`
        };
      default:
        return {
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D5A] dark:text-[#52B788]" />,
          bg: 'bg-[#2E7D5A]/10 text-[#2E7D5A] dark:text-[#52B788] border-[#2E7D5A]/30',
          title: 'تطابق في الفاصلة'
        };
    }
  };

  const badge = getTypeBadge();

  return (
    <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3 sm:p-3.5 shadow-xs space-y-2.5 animate-in fade-in duration-150">
      
      {/* 1. Header Bar: Location Reference, Badge, Navigation, Close */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DED8C9]/80 dark:border-[#33433F]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold font-mono">
            <BookOpen className="w-3.5 h-3.5" />
            <span>آية {kufiAyahNum} (حفص) ↔ {madaniAyahs.map(a => `آية ${a.numberInSurah}`).join('، ')} (ورش)</span>
          </div>

          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border text-xs font-bold ${badge.bg}`}>
            {badge.icon}
            <span>{badge.title}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hasDivergences && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrevDiff}
                className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                title="الفرق السابق"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onNextDiff}
                className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                title="الفرق التالي"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            title="إغلاق بطاقة التحليل"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Scholarly Explanation of Verse Shift / Alignment (compact strip) */}
      {kufiShiftInfo.description && (
        <div className="py-1 px-2.5 rounded-[5px] border border-[#DED8C9]/70 dark:border-[#33433F]/70 bg-[#F7F4EA]/60 dark:bg-[#121C1B]/60 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <strong className="text-[#0F1419] dark:text-[#F4F0E7] ml-1">توجيه الفاصلة:</strong>
          <span>{kufiShiftInfo.description}</span>
        </div>
      )}

      {/* 3. Word-Level Lexical & Reading Differences (Compact rows) */}
      {wordDiffPairs.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
              <span>الفروق اللفظية والقرائية في الآية ({wordDiffPairs.length}):</span>
            </span>
          </div>

          <div className="space-y-1">
            {wordDiffPairs.map((pair, idx) => (
              <div 
                key={`diff-pair-${idx}`}
                className="py-1.5 px-2.5 rounded-[5px] border border-[#B8935F]/30 bg-[#F7F2E8]/40 dark:bg-[#262118]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] text-[10px] font-bold">
                    {pair.type}
                  </span>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[#7B8885] font-mono">حفص:</span>
                    <span className="font-quran-hafs text-lg font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {pair.kufi}
                    </span>

                    <ArrowRightLeft className="w-3 h-3 text-[#B8935F]" />

                    <span className="text-[10px] text-[#7B8885] font-mono">ورش:</span>
                    <span className="font-quran-warsh text-lg font-bold text-[#2E7D5A] dark:text-[#52B788]">
                      {pair.madani}
                    </span>
                  </div>
                </div>

                {pair.explanation && (
                  <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                    {pair.explanation}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Side-by-Side Verse Texts (Compact) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
        
        {/* Kufi Full Text */}
        <div className="p-2.5 rounded-[5px] border border-[#1A5C5C]/25 bg-[#F7F4EA]/80 dark:bg-[#121C1B]/80 space-y-1">
          <div className="flex items-center justify-between text-xs border-b border-[#DED8C9]/50 dark:border-[#33433F]/50 pb-1">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              المصحف الكوفي (حفص) · آية {kufiAyahNum}
            </span>
            <span className="text-[10px] font-mono text-[#7B8885]">
              {kufiWordsCount} كلمة
            </span>
          </div>
          <p className="font-quran-hafs text-base sm:text-lg text-right leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]">
            {kufiAyah.textUthmani}
          </p>
        </div>

        {/* Madani Full Text */}
        <div className="p-2.5 rounded-[5px] border border-[#2E7D5A]/25 bg-[#F7F4EA]/80 dark:bg-[#121C1B]/80 space-y-1">
          <div className="flex items-center justify-between text-xs border-b border-[#DED8C9]/50 dark:border-[#33433F]/50 pb-1">
            <span className="font-bold text-[#2E7D5A] dark:text-[#52B788]">
              المصحف المدني (ورش) · {madaniAyahs.map(a => `آية ${a.numberInSurah}`).join(' و ')}
            </span>
            <span className="text-[10px] font-mono text-[#7B8885]">
              {madaniWordsCount} كلمة
            </span>
          </div>
          <div className="space-y-1">
            {madaniAyahs.map((mA, idx) => (
              <p key={`m-${mA.numberInSurah}-${idx}`} className="font-quran-warsh text-base sm:text-lg text-right leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]">
                {madaniAyahs.length > 1 && (
                  <span className="inline-block ml-1.5 px-1 py-0.2 rounded text-[10px] font-mono font-bold bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788]">
                    آية {mA.numberInSurah}:
                  </span>
                )}
                {mA.textUthmani}
              </p>
            ))}
          </div>
        </div>

      </div>

    </div>
  );
};
