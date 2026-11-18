import React, { useState } from 'react';
import {
  Sparkles,
  BookOpen,
  Quote,
  Network,
  ChevronLeft
} from 'lucide-react';
import { SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { formatSurahName } from '../utils/arabic';
import { 
  HawameemAggregateReport, 
  HAWAMEEM_METADATA, 
  HAWAMEEM_TRADITIONS, 
  HAWAMEEM_SURAH_NUMBERS 
} from '../utils/hawameemData';
import { getHeatmapColorByRatio } from '../design/heatmapPalette';

interface HawameemOpeningsProps {
  report: HawameemAggregateReport;
  onOpenInReader?: (surahNumber: number) => void;
  onSelectSurah?: (surah: SurahData) => void;
}

export const HawameemOpenings: React.FC<HawameemOpeningsProps> = ({
  report,
  onOpenInReader,
  onSelectSurah
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [selectedPair, setSelectedPair] = useState<{ surahA: number; surahB: number } | null>(null);

  // Helper to get similarity between any two surahs
  const getSimilarity = (numA: number, numB: number): number => {
    if (numA === numB) return 100;
    const found = report.similarityMatrix7x7.find(
      x => (x.surahA === numA && x.surahB === numB) || (x.surahA === numB && x.surahB === numA)
    );
    return found ? found.similarity : 0;
  };

  const categoryCount = Object.keys(report.hawameemLettersStats[0]?.letterDeviations || {}).length || 0;
  const offDiagonalSims = report.similarityMatrix7x7
    .filter(x => x.surahA !== x.surahB)
    .map(x => x.similarity);
  const minPairSimilarity = offDiagonalSims.length > 0 ? Math.min(...offDiagonalSims) : 0;

  return (
    <div className="space-y-8">
      {/* SECTION 1: The 7 Openings & Tanzil Verses */}
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#B8935F] dark:text-[#C5A16A]" />
            فواتح الحواميم السبع والاقتران المعجز بقضية «تنزيل الكتاب»
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1">
            ظاهرة لافتة لا تتكرر بهذا التتابع في القرآن: كل سورة من الحواميم تفتتح بـ ﴿حم﴾ ويعقبها فوراً ذكر الوحي ونزول القرآن الكريم والصفات الإلهية العلية.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {HAWAMEEM_SURAH_NUMBERS.map(surahNum => {
            const meta = HAWAMEEM_METADATA[surahNum];
            const surah = report.surahs.find(s => s.number === surahNum);
            const lStat = report.hawameemLettersStats.find(s => s.surahNumber === surahNum);

            return (
              <div 
                key={surahNum}
                className={`p-4 rounded-[8px] border flex flex-col justify-between transition-all hover:shadow-md ${
                  isLight 
                    ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]' 
                    : 'bg-[#172322] border-[#33433F] hover:border-[#2B7470]'
                }`}
              >
                <div>
                  {/* Surah Header */}
                  <div className="flex items-center justify-between border-b pb-2 mb-3 border-[#DED8C9] dark:border-[#33433F]">
                    <div className="flex items-center gap-2">
                      <span className={`w-7 h-7 rounded-[6px] font-mono font-bold text-xs flex items-center justify-center border ${
                        isLight ? 'bg-[#E8F1EF] text-[#1A5C5C] border-[#1A5C5C]/30' : 'bg-[#1A5C5C]/20 text-[#85C4BE] border-[#2B7470]/40'
                      }`}>
                        {surahNum}
                      </span>
                      <div>
                        <h4 className={`font-heading text-base font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                          {formatSurahName(meta.name)}
                        </h4>
                        <span className={`text-[10px] ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                          {meta.historicalNames.join(' • ')}
                        </span>
                      </div>
                    </div>

                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] font-bold border ${
                      isLight ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#B8935F]/30' : 'bg-[#262118] text-[#C5A16A] border-[#C5A16A]/30'
                    }`}>
                      ح+م: {lStat?.haPlusMeemPercentage}%
                    </span>
                  </div>

                  {/* Opening Quranic Text */}
                  <div className={`p-3 rounded-[6px] border mb-3 text-center ${
                    isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                  }`}>
                    <div className={`font-quran text-2xl font-bold mb-1.5 leading-relaxed ${
                      isLight ? 'text-[#1A5C5C]' : 'text-[#2B7470]'
                    }`}>
                      {meta.openingUthmani}
                    </div>
                    <div className={`font-quran text-sm leading-loose ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                      {meta.followingVerseUthmani}
                    </div>
                  </div>

                  {/* Divine Attributes Highlight */}
                  <div className="text-xs space-y-1.5 mb-3">
                    <div className={`text-[11px] font-bold ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                      الصفات الإلهية المقترنة بالتنزيل:
                    </div>
                    <div className={`px-2.5 py-1.5 rounded-[6px] font-medium text-[11px] border ${
                      isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
                    }`}>
                      {meta.divineAttributesInOpening}
                    </div>
                  </div>

                  {/* Thematic Summary */}
                  <div className={`text-xs line-clamp-3 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                    {meta.thematicSummary}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between text-xs">
                  {onOpenInReader && (
                    <button
                      type="button"
                      onClick={() => onOpenInReader(surahNum)}
                      className={`hover:underline flex items-center gap-1 font-bold cursor-pointer ${
                        isLight ? 'text-[#1A5C5C] hover:text-[#134444]' : 'text-[#2B7470] hover:text-[#3B9691]'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      تلاوة السورة
                    </button>
                  )}
                  {onSelectSurah && surah && (
                    <button
                      type="button"
                      onClick={() => onSelectSurah(surah)}
                      className={`flex items-center gap-0.5 cursor-pointer font-semibold ${
                        isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#B7C1BC] hover:text-[#F4F0E7]'
                      }`}
                    >
                      تحليل البصمة
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: Inter-Hawameem Cosine Similarity Matrix (7x7) */}
      <div className={`p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F] shadow-md'
      }`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
              <Network className="w-5 h-5 text-[#1A5C5C] dark:text-[#2B7470]" />
              مصفوفة التشابه الحرفي والأسلوبي البيني (7×7)
            </h3>
            <p className={`text-xs mt-1 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
              معامل التشابه التوافقي (Cosine Similarity) القائم على متجهات التوزيع النسبي للـ {categoryCount} فئة/حرفاً بين كل زوجين من سور الحواميم.
            </p>
          </div>
          <span className={`text-xs font-mono px-2.5 py-1 rounded-[4px] font-bold border ${
            isLight ? 'bg-[#E8F1EF] text-[#1A5C5C] border-[#1A5C5C]/30' : 'bg-[#1A5C5C]/20 text-[#85C4BE] border-[#2B7470]/40'
          }`}>
            أدنى تشابه بينها: {minPairSimilarity.toFixed(2)}%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse min-w-[600px]">
            <thead>
              <tr className={`border-b text-xs font-bold ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
              }`}>
                <th className="px-3 py-2 text-right">السورة</th>
                {HAWAMEEM_SURAH_NUMBERS.map(num => (
                  <th key={num} className="px-3 py-2">
                    <div className="font-heading text-sm">{HAWAMEEM_METADATA[num]?.name}</div>
                    <div className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>({num})</div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className={`divide-y text-xs font-mono ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#1C423E]'}`}>
              {HAWAMEEM_SURAH_NUMBERS.map(numA => (
                <tr key={numA} className={isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#163330]'}>
                  <td className={`px-3 py-2 text-right font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                    <span className="font-heading text-sm">{HAWAMEEM_METADATA[numA]?.name}</span>
                    <span className={`text-[10px] mr-1.5 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>({numA})</span>
                  </td>

                  {HAWAMEEM_SURAH_NUMBERS.map(numB => {
                    const sim = getSimilarity(numA, numB);
                    const isIdentical = numA === numB;
                    const isHovered = selectedPair && 
                      ((selectedPair.surahA === numA && selectedPair.surahB === numB) || 
                       (selectedPair.surahA === numB && selectedPair.surahB === numA));

                    // Heatmap color intensity based on similarity 95-100% using unified 7-stop palette
                    const ratio = Math.max(0, Math.min(1, (sim - 95) / 5));
                    const stop = getHeatmapColorByRatio(ratio, isLight);
                    const bgColor = isIdentical 
                      ? (isLight ? '#B8935F' : '#C5A16A') 
                      : stop.bg;
                    const textColor = isIdentical
                      ? '#FFFFFF'
                      : stop.text;

                    return (
                      <td 
                        key={numB}
                        onMouseEnter={() => setSelectedPair({ surahA: numA, surahB: numB })}
                        onMouseLeave={() => setSelectedPair(null)}
                        className={`p-1.5 transition-all cursor-pointer ${
                          isHovered ? 'ring-2 ring-[#1A5C5C] dark:ring-[#2B7470] z-10' : ''
                        }`}
                      >
                        <div 
                          style={{ backgroundColor: bgColor, color: textColor }}
                          className="py-2 px-1 rounded-[4px] font-bold text-xs"
                        >
                          {sim.toFixed(1)}%
                        </div>
                      </td>
                    );

                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedPair && selectedPair.surahA !== selectedPair.surahB && (
          <div className={`mt-4 p-3 rounded-[6px] border text-xs flex items-center justify-between ${
            isLight ? 'bg-[#E8F1EF] border-[#1A5C5C]/30 text-[#0F1419]' : 'bg-[#1A5C5C]/20 border-[#2B7470]/40 text-[#F4F0E7]'
          }`}>
            <div>
              التشابه الحرفي بين <strong>{formatSurahName(HAWAMEEM_METADATA[selectedPair.surahA]?.name || '')}</strong> و <strong>{formatSurahName(HAWAMEEM_METADATA[selectedPair.surahB]?.name || '')}</strong>:
              {' '}<strong className="font-mono text-sm">{getSimilarity(selectedPair.surahA, selectedPair.surahB).toFixed(2)}%</strong>
            </div>
            <span className={`text-[11px] ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
              تطابق هيكلي ونسبي متين في البنية الصرفية والحرفية
            </span>
          </div>
        )}
      </div>

      {/* SECTION 3: Athar and Traditional Traditions on Hawameem */}
      <div className={`p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F] shadow-md'
      }`}>
        <h3 className={`text-base font-bold flex items-center gap-2 mb-4 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
          <Quote className="w-5 h-5 text-[#B8935F] dark:text-[#C5A16A]" />
          من لطائف الآثار النبوية ومأثور الصحابة في فضل «آل حـم»
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {HAWAMEEM_TRADITIONS.map((item, idx) => (
            <div 
              key={idx}
              className={`p-4 rounded-[8px] border flex flex-col justify-between ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] shadow-2xs' : 'bg-[#121C1B] border-[#33433F] shadow-2xs'
              }`}
            >
              <p className={`font-quran text-base font-bold leading-relaxed mb-3 ${
                isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
              }`}>
                {item.quote}
              </p>
              <div className={`text-xs border-t pt-2 ${
                isLight ? 'text-[#53605E] border-[#DED8C9]' : 'text-[#B7C1BC] border-[#33433F]'
              }`}>
                {item.source}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
