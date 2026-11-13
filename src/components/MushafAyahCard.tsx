import React from 'react';
import {
  ArrowRightLeft,
  Split,
  GitMerge,
  Sparkles
} from 'lucide-react';
import { QuranAyah } from '../types';
import { AyahShiftInfo, WordTokenAnalysis } from '../utils/mushafVerseDiff';
import { ColoringMode, WordDiffDepth } from './MushafDifferenceToolbar';

export interface WordClickInfo {
  word: string;
  partner?: string;
  type: string;
  explanation?: string;
}

export interface MushafAyahCardProps {
  id: string;
  mushaf: 'kufi' | 'madani';
  ayah: QuranAyah;
  ayahNum: number;
  isSelected: boolean;
  shiftInfo?: AyahShiftInfo;
  wordTokens?: WordTokenAnalysis[];
  coloringMode: ColoringMode;
  wordDiffDepth: WordDiffDepth;
  showCrossVerseStops: boolean;
  fontSize: 'normal' | 'large' | 'xlarge';
  onSelectAyah: (ayahNum: number) => void;
  onWordClick: (info: WordClickInfo) => void;
}

const fontClasses: Record<'normal' | 'large' | 'xlarge', string> = {
  normal: 'text-base sm:text-lg leading-[2.2]',
  large: 'text-lg sm:text-xl leading-[2.4]',
  xlarge: 'text-xl sm:text-2xl leading-[2.6]'
};

export const MushafAyahCardComponent: React.FC<MushafAyahCardProps> = ({
  id,
  mushaf,
  ayah,
  ayahNum,
  isSelected,
  shiftInfo,
  wordTokens = [],
  coloringMode,
  wordDiffDepth,
  showCrossVerseStops,
  fontSize,
  onSelectAyah,
  onWordClick
}) => {
  const isKufi = mushaf === 'kufi';

  const handleClick = () => {
    if (isKufi) {
      onSelectAyah(ayahNum);
    } else {
      const target = (ayah.numberInHafs && ayah.numberInHafs.length > 0) ? ayah.numberInHafs[0] : ayahNum;
      onSelectAyah(target);
    }
  };

  const cardBorderAndBg = isSelected
    ? isKufi
      ? 'bg-[#1A5C5C]/10 border-[#1A5C5C] ring-1 ring-[#1A5C5C]'
      : 'bg-[#2E7D5A]/10 border-[#2E7D5A] ring-1 ring-[#2E7D5A]'
    : shiftInfo && shiftInfo.type !== 'exact'
      ? isKufi
        ? 'bg-[#F7F2E8] dark:bg-[#1D2B29] border-[#B8935F]/40 hover:border-[#1A5C5C]'
        : 'bg-[#F7F2E8] dark:bg-[#1D2B29] border-[#B8935F]/40 hover:border-[#2E7D5A]'
      : isKufi
        ? 'bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 border-[#DED8C9]/60 dark:border-[#33433F]/60 hover:border-[#1A5C5C]/40'
        : 'bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 border-[#DED8C9]/60 dark:border-[#33433F]/60 hover:border-[#2E7D5A]/40';

  const fontClass = fontClasses[fontSize] || fontClasses.large;
  const fontFamily = isKufi ? 'font-quran-hafs' : 'font-quran-warsh';

  return (
    <div
      id={id}
      onClick={handleClick}
      className={`p-3 rounded-[6px] border transition-all cursor-pointer ${cardBorderAndBg}`}
    >
      {/* Ayah Header Line */}
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-[#DED8C9]/40 dark:border-[#33433F]/40 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
            آية {ayahNum}
          </span>

          {/* Counterpart label */}
          {isKufi ? (
            shiftInfo && shiftInfo.mappedNumbers.length > 0 && shiftInfo.type !== 'exact' && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                ورش: {shiftInfo.mappedNumbers.join('، ')}
              </span>
            )
          ) : (
            ayah.numberInHafs && ayah.numberInHafs.length > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                حفص: {ayah.numberInHafs.join('، ')}
              </span>
            )
          )}

          {/* Shift & Diff Badges */}
          {shiftInfo?.type === 'split' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] font-bold flex items-center gap-1">
              <Split className="w-2.5 h-2.5" />
              <span>انقسام</span>
            </span>
          )}
          {shiftInfo?.type === 'merged' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#2E6F7E]/15 text-[#2E6F7E] dark:text-[#68B6C7] font-bold flex items-center gap-1">
              <GitMerge className="w-2.5 h-2.5" />
              <span>دمج</span>
            </span>
          )}
          {isKufi && shiftInfo?.type === 'shifted' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold flex items-center gap-1">
              <ArrowRightLeft className="w-2.5 h-2.5" />
              <span>زحزحة ({shiftInfo.shiftOffset > 0 ? `+${shiftInfo.shiftOffset}` : shiftInfo.shiftOffset})</span>
            </span>
          )}

          {shiftInfo?.hasWordDiff && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] font-bold flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" />
              <span>فروق ألفاظ ({shiftInfo.wordDiffCount})</span>
            </span>
          )}
        </div>

        <span className="text-[10px] text-[#7B8885] font-mono">{isKufi ? 'حفص' : 'ورش'}</span>
      </div>

      {/* Quranic Text Content */}
      {coloringMode === 'none' || wordTokens.length === 0 ? (
        <p className={`${fontFamily} text-right select-text text-[#0F1419] dark:text-[#F4F0E7] ${fontClass}`}>
          {ayah.textUthmani}
        </p>
      ) : (
        <p className={`${fontFamily} text-right select-text text-[#0F1419] dark:text-[#F4F0E7] ${fontClass}`}>
          {wordTokens.map((token, wIdx) => {
            const isLexical = token.type === 'lexical_diff';
            const isReading = token.type === 'reading_diff';
            const isOrtho = token.type === 'orthographic_diff' && wordDiffDepth === 'all';
            const isHighlight = 
              (coloringMode === 'all' || coloringMode === 'words') ? (isLexical || isReading || isOrtho) :
              coloringMode === 'lexical' ? isLexical :
              coloringMode === 'farsh' ? (isReading || isOrtho) :
              false;

            const crossBreak = showCrossVerseStops 
              ? shiftInfo?.crossVerseBreaks.find(b => b.wordIndex === wIdx)
              : undefined;

            let wordStyle = 'inline-block mx-0.5 transition-colors rounded-[3px]';
            if (isHighlight) {
              if (isLexical) {
                wordStyle += ' bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] px-1 py-0.5 border-b-2 border-[#A84B4B] cursor-pointer';
              } else if (isReading) {
                wordStyle += ' bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] px-1 py-0.5 border-b-2 border-[#B8935F] cursor-pointer';
              } else if (isOrtho) {
                wordStyle += ' bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] px-1 py-0.5 border-b border-dashed border-[#1A5C5C] cursor-pointer';
              }
            }

            return (
              <React.Fragment key={`${mushaf}-w-${ayahNum}-${wIdx}`}>
                <span
                  onClick={(e) => {
                    if (isHighlight) {
                      e.stopPropagation();
                      onWordClick({
                        word: token.clean || token.raw,
                        partner: token.partner,
                        type: isLexical ? 'اختلاف رسم/حرف' : isReading ? 'اختلاف قراءة/فرش' : 'اختلاف ضبط عثماني',
                        explanation: token.explanation
                      });
                    }
                  }}
                  className={wordStyle}
                  title={isHighlight ? (token.explanation || `${token.clean} ↔ ${token.partner}`) : undefined}
                >
                  {token.raw}
                </span>
                {crossBreak && (
                  <span 
                    className={`inline-flex items-center gap-1 mx-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border align-middle ${
                      isKufi
                        ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/30'
                        : 'bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788] border-[#2E7D5A]/30'
                    }`}
                    title={crossBreak.label}
                  >
                    <span>۝</span>
                    <span>{crossBreak.label}</span>
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </p>
      )}
    </div>
  );
};

export const MushafAyahCard = React.memo(MushafAyahCardComponent);
