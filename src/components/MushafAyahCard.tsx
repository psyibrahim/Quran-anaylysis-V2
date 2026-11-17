import React from 'react';
import {
  ArrowRightLeft,
  Split,
  GitMerge,
  Sparkles,
} from 'lucide-react';
import { QuranAyah } from '../types';
import {
  AyahShiftInfo,
  DiffCategory,
  getCategoryVisualMeta,
  VerificationStatus,
  WordDiffType,
  WordDisplayProjection,
  WordTokenAnalysis,
} from '../utils/mushafVerseDiff';
import { ColoringMode, WordDiffDepth } from './MushafDifferenceToolbar';

export interface WordClickInfo {
  word: string;
  partner?: string;
  kufiText?: string;
  madaniText?: string;
  clickedMushaf?: 'kufi' | 'madani';
  type: string;
  explanation?: string;
  primaryCategory?: DiffCategory;
  secondaryTags?: DiffCategory[];
  verificationStatus?: VerificationStatus;
  sourceRef?: string;
  hasDaggerAlifDiff?: boolean;
}

export interface MushafAyahCardProps {
  id: string;
  mushaf: 'kufi' | 'madani';
  ayah: QuranAyah;
  ayahNum: number;
  isSelected: boolean;
  shiftInfo?: AyahShiftInfo;
  wordTokens?: WordTokenAnalysis[];
  wordProjections?: WordDisplayProjection[];
  coloringMode: ColoringMode;
  wordDiffDepth: WordDiffDepth;
  showCrossVerseStops: boolean;
  fontSize: 'normal' | 'large' | 'xlarge';
  onSelectAyah: (ayahNum: number) => void;
  onWordClick: (info: WordClickInfo) => void;
}

const fontClasses: Record<'normal' | 'large' | 'xlarge', string> = {
  normal: 'text-lg leading-[2.2]',
  large: 'text-xl leading-[2.4]',
  xlarge: 'text-2xl leading-[2.6]',
};

function mapLegacyTypeToCategory(legacyType: WordDiffType): DiffCategory {
  switch (legacyType) {
    case 'reading_diff':
      return 'canonical_qiraah';
    case 'lexical_diff':
      return 'lexical_variant';
    case 'orthographic_diff':
      return 'rasm_orthography';
    case 'identical':
    default:
      return 'identical';
  }
}

export const MushafAyahCardComponent: React.FC<MushafAyahCardProps> = ({
  id,
  mushaf,
  ayah,
  ayahNum,
  isSelected,
  shiftInfo,
  wordTokens = [],
  wordProjections,
  coloringMode,
  wordDiffDepth,
  showCrossVerseStops,
  fontSize,
  onSelectAyah,
  onWordClick,
}) => {
  const isKufi = mushaf === 'kufi';

  const handleClick = () => {
    if (isKufi) {
      onSelectAyah(ayahNum);
    } else {
      const target =
        ayah.numberInHafs && ayah.numberInHafs.length > 0
          ? ayah.numberInHafs[0]
          : ayahNum;
      onSelectAyah(target);
    }
  };

  const cardBorderAndBg = isSelected
    ? isKufi
      ? 'bg-[#1A5C5C]/10 border-[#1A5C5C] ring-1 ring-[#1A5C5C]'
      : 'bg-[#2E7D5A]/10 border-[#2E7D5A] ring-1 ring-[#2E7D5A]'
    : shiftInfo && shiftInfo.type !== 'exact'
    ? 'bg-[#F7F2E8] dark:bg-[#1D2B29] border-[#B8935F]/40 hover:border-[#1A5C5C]'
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
            shiftInfo &&
            shiftInfo.mappedNumbers.length > 0 &&
            shiftInfo.type !== 'exact' && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[3px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                ورش: {shiftInfo.mappedNumbers.join('، ')}
              </span>
            )
          ) : (
            ayah.numberInHafs &&
            ayah.numberInHafs.length > 0 && (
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
              <span>
                زحزحة ({shiftInfo.shiftOffset > 0 ? `+${shiftInfo.shiftOffset}` : shiftInfo.shiftOffset})
              </span>
            </span>
          )}

          {shiftInfo?.hasWordDiff && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] font-bold flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" />
              <span>فروق ألفاظ ({shiftInfo.wordDiffCount})</span>
            </span>
          )}
        </div>

        <span className="text-[10px] text-[#7B8885] font-mono">
          {isKufi ? 'حفص' : 'ورش'}
        </span>
      </div>

      {/* Quranic Text Content */}
      {coloringMode === 'none' || wordTokens.length === 0 ? (
        <p
          className={`${fontFamily} text-right select-text text-[#0F1419] dark:text-[#F4F0E7] ${fontClass}`}
        >
          {ayah.textUthmani}
        </p>
      ) : (
        <p
          className={`${fontFamily} text-right select-text text-[#0F1419] dark:text-[#F4F0E7] ${fontClass}`}
        >
          {wordTokens.map((token, tokIdx) => {
            if (token.kind === 'symbol') {
              return (
                <span
                  key={`${mushaf}-sym-${ayahNum}-${tokIdx}`}
                  className="inline-block mx-0.5 text-[#7B8885] dark:text-[#8B9B96]"
                >
                  {token.raw}
                </span>
              );
            }

            const wIdx = token.wordIndex ?? tokIdx;
            const proj = wordProjections ? wordProjections[wIdx] : undefined;

            let highlightCat: DiffCategory | null = null;
            let highlightStatus: VerificationStatus = token.verificationStatus ?? 'verified';

            if (proj) {
              highlightCat = coloringMode === 'shift' ? null : proj.highlightColorCategory;
              if (proj.primaryUnit) {
                highlightStatus = proj.primaryUnit.verificationStatus;
              }
            } else {
              // Fallback when caller omits explicit wordProjections (e.g. unit tests passing tokens directly)
              const fallbackCat =
                token.primaryCategory && token.primaryCategory !== 'identical'
                  ? token.primaryCategory
                  : mapLegacyTypeToCategory(token.type);
              const isLex =
                fallbackCat === 'lexical_variant' || fallbackCat === 'insertion_omission';
              const isQiraah = fallbackCat === 'canonical_qiraah';
              const isOrthoOrDia =
                (fallbackCat === 'rasm_orthography' || fallbackCat === 'diacritic_diff') &&
                (wordDiffDepth === 'all' || !token.unit || token.verificationStatus !== 'non_substantive');
              const matchesMode =
                coloringMode === 'all' || coloringMode === 'words'
                  ? isLex || isQiraah || isOrthoOrDia
                  : coloringMode === 'lexical'
                  ? isLex
                  : coloringMode === 'farsh'
                  ? isQiraah || isOrthoOrDia
                  : false;
              if (matchesMode && !token.unit?.facets.isPerformanceOnly) {
                highlightCat = fallbackCat;
              }
            }

            const isHighlight = highlightCat !== null && highlightCat !== 'identical';
            const visualMeta = isHighlight
              ? getCategoryVisualMeta(highlightCat, highlightStatus)
              : null;

            const crossBreak = showCrossVerseStops
              ? shiftInfo?.crossVerseBreaks.find(b => b.wordIndex === wIdx)
              : undefined;

            const wordStyle =
              'inline-block mx-0.5 transition-colors rounded-[3px]' +
              (visualMeta ? ` ${visualMeta.wordHighlightClass}` : '');

            const activeUnit = proj?.primaryUnit ?? token.unit;
            const displayTypeLabel = visualMeta?.labelAr ?? 'تطابق';
            const partnerDisplay = activeUnit
              ? isKufi
                ? activeUnit.madaniText
                : activeUnit.kufiText
              : token.partner;
            const explanationDisplay =
              activeUnit?.verificationMeta.explanationAr ?? token.explanation;

            return (
              <React.Fragment key={`${mushaf}-w-${ayahNum}-${tokIdx}`}>
                <span
                  onClick={e => {
                    if (isHighlight) {
                      e.stopPropagation();
                      const kufiWordDisplay =
                        activeUnit?.kufiText ?? (isKufi ? token.clean || token.raw : partnerDisplay);
                      const madaniWordDisplay =
                        activeUnit?.madaniText ?? (isKufi ? partnerDisplay : token.clean || token.raw);
                      onWordClick({
                        word:
                          (isKufi ? activeUnit?.kufiText : activeUnit?.madaniText) ||
                          token.clean ||
                          token.raw,
                        partner: partnerDisplay,
                        kufiText: kufiWordDisplay,
                        madaniText: madaniWordDisplay,
                        clickedMushaf: mushaf,
                        type: displayTypeLabel,
                        explanation: explanationDisplay,
                        primaryCategory: activeUnit?.primaryCategory ?? highlightCat ?? undefined,
                        secondaryTags: activeUnit?.secondaryTags ?? token.secondaryTags,
                        verificationStatus: activeUnit?.verificationStatus ?? highlightStatus,
                        sourceRef: activeUnit?.verificationMeta.sourceRef ?? token.sourceRef,
                        hasDaggerAlifDiff: activeUnit?.facets.hasDaggerAlifDiff,
                      });
                    }
                  }}
                  className={wordStyle}
                  title={
                    isHighlight
                      ? explanationDisplay || `${token.clean} ↔ ${partnerDisplay || ''}`
                      : undefined
                  }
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
