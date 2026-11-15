import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { LexicalNormalizationLevel } from '../utils/lexicalFilters';
import {
  LEXICAL_NORMALIZATION_EXAMPLES,
  LEXICAL_NORMALIZATION_LEVELS,
  LEXICAL_NORMALIZATION_STATS_IMPACT,
  LEXICAL_NORMALIZATION_TEXT_DISCLAIMER,
} from '../utils/lexicalNormalizationMeta';

export interface LexicalNormalizationExplainerProps {
  activeLevel: LexicalNormalizationLevel;
  defaultExpanded?: boolean;
  /** عند التمرير من خارج المكون للتحكم في فتح بطاقة التفاصيل (مثل زر شريط الأدوات) */
  controlledExpanded?: boolean;
  onToggleExpanded?: () => void;
  hideCompactSummary?: boolean;
}

export const LexicalNormalizationExplainer: React.FC<LexicalNormalizationExplainerProps> = ({
  activeLevel,
  defaultExpanded = false,
  controlledExpanded,
  onToggleExpanded,
  hideCompactSummary = false,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [internalExpanded, setInternalExpanded] = useState<boolean>(defaultExpanded);

  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;
  const handleToggle = () => {
    if (onToggleExpanded) {
      onToggleExpanded();
    } else {
      setInternalExpanded(prev => !prev);
    }
  };

  const l3 = LEXICAL_NORMALIZATION_LEVELS.L3;
  const l5 = LEXICAL_NORMALIZATION_LEVELS.L5;
  const activeInfo = LEXICAL_NORMALIZATION_LEVELS[activeLevel];

  const boxClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]';
  const innerCardClass = isLight
    ? 'bg-[#FBF9F2] border-[#E8E2D6]'
    : 'bg-[#172322] border-[#23302D]';
  const mutedText = isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]';

  return (
    <div className={`rounded-[6px] border px-2.5 py-2 text-[11px] font-sans-arabic space-y-2 ${boxClass}`}>
      {!hideCompactSummary && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1 leading-relaxed">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Info className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
              <span className="font-bold">
                المستوى النشط: {activeInfo.label}
              </span>
              <span className={mutedText}>— {activeInfo.shortDefinition}</span>
            </div>
            <div className={`text-[10.5px] ${mutedText}`}>
              مثال سريع: «<span className="font-heading text-[#0F1419] dark:text-[#F4F0E7]">بِٱللَّهِ</span>» (2:8) و«<span className="font-heading text-[#0F1419] dark:text-[#F4F0E7]">وَٱللَّهُ</span>» (2:19) تبقيان مستقلتين في <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{l3.label}</strong>، وتُدمجان تحت «الله» في <strong className="text-[#8C6B37] dark:text-[#C5A16A]">{l5.label}</strong> · دون تغيير النص القرآني نفسه.
            </div>
          </div>

          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={handleToggle}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-[10.5px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
              isExpanded
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7]'
                : isLight
                  ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#1A5C5C] hover:border-[#1A5C5C]/50'
                  : 'bg-[#172322] border-[#33433F] text-[#79A9A0] hover:border-[#2B7470]/60'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            <span>{isExpanded ? 'إخفاء التفاصيل والأمثلة' : 'التفاصيل والأمثلة القرآنية'}</span>
            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      )}

      {isExpanded && (
        <div className={`space-y-2.5 ${!hideCompactSummary ? 'pt-2 border-t border-[#DED8C9]/70 dark:border-[#23302D]' : ''}`}>
          {/* مقارنة تعريفية للمستويين */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div
              className={`p-2.5 rounded-[6px] border space-y-1 ${
                activeLevel === 'L3'
                  ? isLight
                    ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/45'
                    : 'bg-[#183130]/55 border-[#2B7470]/60'
                  : innerCardClass
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#1A5C5C] dark:text-[#79A9A0]">
                  {l3.label}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-[3px] border ${innerCardClass} ${mutedText}`}>
                  الافتراضي بالمحرك
                </span>
              </div>
              <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>{l3.shortDefinition}</p>
              <ul className={`list-disc list-inside space-y-0.5 text-[10.5px] leading-relaxed ${mutedText}`}>
                {l3.detailedRules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>

            <div
              className={`p-2.5 rounded-[6px] border space-y-1 ${
                activeLevel === 'L5'
                  ? isLight
                    ? 'bg-[#FBF6EB] border-[#B8935F]/55'
                    : 'bg-[#211C13] border-[#6E5631]'
                  : innerCardClass
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A]">
                  {l5.label}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-[3px] border ${innerCardClass} ${mutedText}`}>
                  فئات مغلقة فقط
                </span>
              </div>
              <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>{l5.shortDefinition}</p>
              <ul className={`list-disc list-inside space-y-0.5 text-[10.5px] leading-relaxed ${mutedText}`}>
                {l5.detailedRules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* أمثلة قرآنية حقيقية موثقة من بيانات المصحف */}
          <div className={`p-2.5 rounded-[6px] border space-y-2 ${innerCardClass}`}>
            <div className="font-bold text-[11px]">
              أمثلة حقيقية من النص القرآني (مقارنة المعالجة والدمج):
            </div>

            <div className="space-y-2">
              {LEXICAL_NORMALIZATION_EXAMPLES.map(group => (
                <div key={group.id} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                    <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {group.category}
                    </span>
                    <span className={mutedText}>{group.mergeOutcomeLabel}</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className={`border-b ${isLight ? 'border-[#DED8C9] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'}`}>
                          <th className="py-1 px-1.5 text-right font-semibold">الموضع</th>
                          <th className="py-1 px-1.5 text-right font-semibold">النص الأصلي</th>
                          <th className="py-1 px-1.5 text-right font-semibold">{l3.label}</th>
                          <th className="py-1 px-1.5 text-right font-semibold">{l5.label}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.tokens.map((tok, i) => (
                          <tr
                            key={`${group.id}-${i}`}
                            className={`border-b last:border-b-0 ${
                              isLight ? 'border-[#E8E2D6]/70' : 'border-[#23302D]/70'
                            }`}
                          >
                            <td className={`py-1 px-1.5 whitespace-nowrap ${mutedText}`}>{tok.ref}</td>
                            <td className="py-1 px-1.5 font-heading font-bold text-xs whitespace-nowrap">{tok.raw}</td>
                            <td className="py-1 px-1.5 font-heading text-xs text-[#1A5C5C] dark:text-[#79A9A0] whitespace-nowrap">{tok.l3}</td>
                            <td className="py-1 px-1.5 font-heading text-xs text-[#8C6B37] dark:text-[#C5A16A] whitespace-nowrap">{tok.l5}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* الأثر الإحصائي والتنبيه المنهجي */}
          <div className={`p-2 rounded-[6px] border space-y-1 text-[10.5px] leading-relaxed ${innerCardClass}`}>
            <p className={mutedText}>{LEXICAL_NORMALIZATION_STATS_IMPACT}</p>
            <p className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
              {LEXICAL_NORMALIZATION_TEXT_DISCLAIMER}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default LexicalNormalizationExplainer;
