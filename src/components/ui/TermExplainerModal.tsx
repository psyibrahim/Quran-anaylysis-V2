import React from 'react';
import { X, BookOpen, Calculator, HelpCircle, Sparkles } from 'lucide-react';
import { Modal } from '../overlay/Modal';

export interface TermExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  symbol?: string;
  englishName?: string;
  statisticalQuestion?: string;
  meaning: string;
  howCalculated: string;
  currentValue?: string | number;
  formula?: string;
  range?: string;
}

export const TermExplainerModal: React.FC<TermExplainerModalProps> = ({
  isOpen,
  onClose,
  title,
  symbol,
  englishName,
  statisticalQuestion,
  meaning,
  howCalculated,
  currentValue,
  formula,
  range,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="md"
      ariaLabel={`شرح مصطلح: ${title}`}
    >
      {/* Header: Title, Symbol, and Close Button */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-[6px] shrink-0 mt-0.5 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#C5A16A]/15 dark:text-[#C5A16A]">
            <HelpCircle className="w-4 h-4" />
          </div>

          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold font-heading text-lg text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                {title}
              </h3>
              {symbol && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#C5A16A]/20 dark:text-[#C5A16A]">
                  {symbol}
                </span>
              )}
            </div>

            {englishName && (
              <p className="text-[11px] font-sans text-[#7B8885] dark:text-[#8B9B96] truncate">
                {englishName}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق النافذة"
          className="p-1.5 rounded-[6px] shrink-0 text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Content Body */}
      <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
        {currentValue !== undefined && (
          <div className="p-2.5 rounded-[6px] flex items-center justify-between border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
            <span className="text-xs font-mono text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
              <span>القيمة في هذا الموضع:</span>
            </span>
            <span className="font-mono font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
              {currentValue}
            </span>
          </div>
        )}

        {statisticalQuestion && (
          <div className="p-3.5 rounded-[6px] border border-[#1A5C5C]/30 dark:border-[#C5A16A]/35 bg-[#FBF9F2] dark:bg-[#172322] space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>السؤال الإحصائي الذي يجيب عنه الرقم:</span>
            </div>
            <p className="text-sm font-semibold leading-relaxed text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
              {statisticalQuestion}
            </p>
          </div>
        )}

        <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold font-heading text-[#1A5C5C] dark:text-[#79A9A0]">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>ماذا يعني هذا المصطلح؟</span>
          </div>
          <p className="text-sm leading-relaxed text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
            {meaning}
          </p>
        </div>

        <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold font-heading text-[#8C6B37] dark:text-[#C5A16A]">
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>كيف توصلنا إلى هذه النتيجة؟</span>
          </div>
          <p className="text-sm leading-relaxed text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
            {howCalculated}
          </p>

          {formula && (
            <div className="pt-1.5">
              <div className="py-1.5 px-2.5 rounded-[6px] font-mono text-[11px] dir-ltr text-center select-all border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/75 dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#C5A16A]">
                {formula}
              </div>
            </div>
          )}

          {range && (
            <div className="pt-1 text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between gap-2">
              <span>المدى / الوحدة:</span>
              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">{range}</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer: Close Button & Esc Hint */}
      <div className="px-4 sm:px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-center justify-between gap-3">
        <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono hidden sm:inline">
          اضغط Esc أو خارج النافذة للإغلاق
        </span>

        <button
          type="button"
          onClick={onClose}
          className="w-full sm:w-auto px-5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white text-xs font-bold transition-colors cursor-pointer text-center mr-auto sm:mr-0"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};
