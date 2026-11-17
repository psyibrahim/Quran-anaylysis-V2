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
  BookOpen,
  ShieldCheck,
  HelpCircle,
} from 'lucide-react';
import {
  AyahShiftInfo,
  DifferenceUnit,
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
  WordTokenAnalysis,
} from '../utils/mushafVerseDiff';
import { QuranAyah } from '../types';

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
  onClose,
  onNextDiff,
  onPrevDiff,
  hasDivergences,
}) => {
  if (!kufiAyah || !kufiShiftInfo) return null;

  const kufiWordsCount = countArabicWords(kufiAyah.textUthmani);
  const madaniWordsCount = madaniAyahs.reduce(
    (sum, a) => sum + countArabicWords(a.textUthmani),
    0
  );

  // Deduplicate unique DifferenceUnits intersecting this ayah (no double counting!)
  const substantiveUnits: DifferenceUnit[] = [];
  const seenIds = new Set<string>();
  for (const unit of kufiShiftInfo.differenceUnits || []) {
    if (seenIds.has(unit.unitId)) continue;
    seenIds.add(unit.unitId);
    if (unit.facets.isPerformanceOnly) continue;
    if (unit.verificationStatus === 'non_substantive') continue;
    if (unit.primaryCategory === 'verse_boundary') continue;
    substantiveUnits.push(unit);
  }

  const getTypeBadge = () => {
    switch (kufiShiftInfo.type) {
      case 'split':
        return {
          icon: <Split className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />,
          bg: 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/30',
          title: `انقسام فاصلة (تقابل الآيات المدنية: ${kufiShiftInfo.mappedNumbers.join('، ')})`,
        };
      case 'merged':
        return {
          icon: <GitMerge className="w-3.5 h-3.5 text-[#2E6F7E] dark:text-[#68B6C7]" />,
          bg: 'bg-[#2E6F7E]/10 text-[#2E6F7E] dark:text-[#68B6C7] border-[#2E6F7E]/30',
          title: `دمج فواصل (ضمن الآية المدنية رقم ${kufiShiftInfo.mappedNumbers.join('، ')})`,
        };
      case 'shifted': {
        const sign =
          kufiShiftInfo.shiftOffset > 0
            ? `+${kufiShiftInfo.shiftOffset}`
            : `${kufiShiftInfo.shiftOffset}`;
        return {
          icon: <ArrowRightLeft className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A]" />,
          bg: 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/40',
          title:
            kufiShiftInfo.mappedNumbers.length > 0
              ? `زحزحة في الترقيم (${sign}) تقابل آية ${kufiShiftInfo.mappedNumbers[0]} بالمدني`
              : kufiShiftInfo.badgeLabel,
        };
      }
      default:
        return {
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D5A] dark:text-[#52B788]" />,
          bg: 'bg-[#2E7D5A]/10 text-[#2E7D5A] dark:text-[#52B788] border-[#2E7D5A]/30',
          title: 'تطابق في الفاصلة',
        };
    }
  };

  const badge = getTypeBadge();

  return (
    <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3 sm:p-3.5 shadow-xs space-y-2.5 animate-in fade-in duration-150">
      {/* 1. Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DED8C9]/80 dark:border-[#33433F]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold font-mono">
            <BookOpen className="w-3.5 h-3.5" />
            <span>
              آية {kufiAyahNum} (حفص) ↔{' '}
              {madaniAyahs.length > 0
                ? madaniAyahs.map(a => `آية ${a.numberInSurah}`).join('، ')
                : 'غير معدودة آية'}{' '}
              (ورش)
            </span>
          </div>

          <div
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border text-xs font-bold ${badge.bg}`}
          >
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

      {/* 2. Scholarly Explanation of Verse Shift / Alignment */}
      {kufiShiftInfo.description && (
        <div className="py-1 px-2.5 rounded-[5px] border border-[#DED8C9]/70 dark:border-[#33433F]/70 bg-[#F7F4EA]/60 dark:bg-[#121C1B]/60 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <strong className="text-[#0F1419] dark:text-[#F4F0E7] ml-1">توجيه الفاصلة:</strong>
          <span>{kufiShiftInfo.description}</span>
        </div>
      )}

      {/* 3. Unique DifferenceUnits (V2 Classification + Dual Tags + Verification Status) */}
      {substantiveUnits.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
              <span>الوحدات الفارقة الموثقة والمرشحة ({substantiveUnits.length}):</span>
            </span>
          </div>

          <div className="space-y-1.5">
            {substantiveUnits.map(unit => {
              const meta = getCategoryVisualMeta(unit.primaryCategory, unit.verificationStatus);
              const isVerified = unit.verificationStatus === 'verified';

              return (
                <div
                  key={unit.unitId}
                  className="py-2 px-2.5 rounded-[5px] border border-[#B8935F]/30 bg-[#F7F2E8]/40 dark:bg-[#262118]/30 space-y-1 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold ${meta.chipClass}`}>
                        {meta.labelAr}
                      </span>

                      {unit.secondaryTags.map(tag => {
                        const secMeta = getCategoryVisualMeta(tag, unit.verificationStatus);
                        return (
                          <span
                            key={`${unit.unitId}-${tag}`}
                            className="px-1.5 py-0.5 rounded-[3px] text-[10px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]"
                          >
                            +{secMeta.labelAr}
                          </span>
                        );
                      })}

                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold ${
                          isVerified
                            ? 'bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788]'
                            : 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]'
                        }`}
                      >
                        {isVerified ? (
                          <ShieldCheck className="w-3 h-3" />
                        ) : (
                          <HelpCircle className="w-3 h-3" />
                        )}
                        <span>{getVerificationStatusLabelAr(unit.verificationStatus)}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#7B8885] font-mono">حفص:</span>
                      <span className="font-quran-hafs text-lg font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {unit.kufiText || '—'}
                      </span>

                      <ArrowRightLeft className="w-3 h-3 text-[#B8935F]" />

                      <span className="text-[10px] text-[#7B8885] font-mono">ورش:</span>
                      <span className="font-quran-warsh text-lg font-bold text-[#2E7D5A] dark:text-[#52B788]">
                        {unit.madaniText || '—'}
                      </span>
                    </div>
                  </div>

                  {unit.verificationMeta.explanationAr && (
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      {unit.verificationMeta.explanationAr}
                    </div>
                  )}
                  {unit.verificationMeta.sourceRef && (
                    <div className="text-[10px] text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                      المرجع العلمي: {unit.verificationMeta.sourceRef}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Side-by-Side Verse Texts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
        <div className="p-2.5 rounded-[5px] border border-[#1A5C5C]/25 bg-[#F7F4EA]/80 dark:bg-[#121C1B]/80 space-y-1">
          <div className="flex items-center justify-between text-xs border-b border-[#DED8C9]/50 dark:border-[#33433F]/50 pb-1">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              المصحف الكوفي (حفص) · آية {kufiAyahNum}
            </span>
            <span className="text-[10px] font-mono text-[#7B8885]">
              {kufiWordsCount} كلمة
            </span>
          </div>
          <p className="font-quran-hafs text-lg text-right leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]">
            {kufiAyah.textUthmani}
          </p>
        </div>

        <div className="p-2.5 rounded-[5px] border border-[#2E7D5A]/25 bg-[#F7F4EA]/80 dark:bg-[#121C1B]/80 space-y-1">
          <div className="flex items-center justify-between text-xs border-b border-[#DED8C9]/50 dark:border-[#33433F]/50 pb-1">
            <span className="font-bold text-[#2E7D5A] dark:text-[#52B788]">
              المصحف المدني (ورش) ·{' '}
              {madaniAyahs.length > 0
                ? madaniAyahs.map(a => `آية ${a.numberInSurah}`).join(' و ')
                : 'بدون مقابل معدود'}
            </span>
            <span className="text-[10px] font-mono text-[#7B8885]">
              {madaniWordsCount} كلمة
            </span>
          </div>
          <div className="space-y-1">
            {madaniAyahs.length === 0 ? (
              <p className="text-xs text-[#7B8885] italic py-2">
                لا تُعدّ هذه البسملة آية مستقلة في العدّ المدني.
              </p>
            ) : (
              madaniAyahs.map((mA, idx) => (
                <p
                  key={`m-${mA.numberInSurah}-${idx}`}
                  className="font-quran-warsh text-lg text-right leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  {madaniAyahs.length > 1 && (
                    <span className="inline-block ml-1.5 px-1 py-0.2 rounded text-[10px] font-mono font-bold bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788]">
                      آية {mA.numberInSurah}:
                    </span>
                  )}
                  {mA.textUthmani}
                </p>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
