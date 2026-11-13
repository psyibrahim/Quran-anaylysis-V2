import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, BookOpen, Calculator, HelpCircle, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getOverlayRoot } from '../overlay/overlayPortal';
import { useOverlayRegistration } from '../overlay/OverlayContext';

export interface TermExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  symbol?: string;
  englishName?: string;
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
  meaning,
  howCalculated,
  currentValue,
  formula,
  range
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const modalRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  // Register in central overlay stack for Escape key and body scroll lock
  useOverlayRegistration({
    type: 'modal',
    isOpen,
    onClose,
    lockScroll: true
  });

  // Focus management
  useEffect(() => {
    if (isOpen) {
      if (typeof document !== 'undefined') {
        previouslyFocusedElementRef.current = document.activeElement as HTMLElement;
      }
      requestAnimationFrame(() => {
        modalRef.current?.focus();
      });
    } else if (previouslyFocusedElementRef.current) {
      previouslyFocusedElementRef.current.focus();
      previouslyFocusedElementRef.current = null;
    }
  }, [isOpen]);

  // Trap tab key inside modal
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && modalRef.current) {
      const focusables = modalRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const overlayRoot = getOverlayRoot();
  if (!overlayRoot) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-overlay-modal-backdrop flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      dir="rtl"
    >
      {/* Dimmed backdrop */}
      <div 
        className="fixed inset-0 bg-black/65 backdrop-blur-xs -z-10 transition-opacity" 
        aria-hidden="true" 
      />

      {/* Modal Dialog Card */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`شرح مصطلح: ${title}`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`relative z-overlay-modal w-full max-w-md max-h-[calc(100vh-2rem)] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[12px] border shadow-2xl focus:outline-hidden transition-all overflow-hidden ${
          isLight 
            ? 'bg-[#FDFBF7] border-[#DED8C9] text-[#0F1419]' 
            : 'bg-[#132221] border-[#2A3E3B] text-[#F4F0E7]'
        }`}
      >
        {/* Header: Title, Symbol, and Close Button */}
        <div className={`p-4 sm:p-5 border-b shrink-0 flex items-start justify-between gap-3 ${
          isLight ? 'border-[#E8E2D6] bg-[#F7F4EA]/60' : 'border-[#263836] bg-[#0E1A19]/60'
        }`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <div className={`p-2 rounded-[8px] shrink-0 mt-0.5 ${
              isLight 
                ? 'bg-[#1A5C5C]/10 text-[#1A5C5C]' 
                : 'bg-[#C5A16A]/15 text-[#C5A16A]'
            }`}>
              <HelpCircle className="w-4 h-4" />
            </div>

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold font-heading text-base sm:text-lg text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                  {title}
                </h3>
                {symbol && (
                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-bold ${
                    isLight 
                      ? 'bg-[#1A5C5C]/10 text-[#1A5C5C]' 
                      : 'bg-[#C5A16A]/20 text-[#C5A16A]'
                  }`}>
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
            className={`p-1.5 rounded-[6px] shrink-0 transition-colors cursor-pointer ${
              isLight 
                ? 'hover:bg-[#EFECE2] text-[#7B8885] hover:text-[#0F1419]' 
                : 'hover:bg-[#1E3331] text-[#8B9B96] hover:text-[#F4F0E7]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
          {/* Current Value Strip (if provided) */}
          {currentValue !== undefined && (
            <div className={`p-2.5 rounded-[8px] flex items-center justify-between border ${
              isLight 
                ? 'bg-[#F4F0E2] border-[#DED8C9] text-[#0F1419]' 
                : 'bg-[#182C2A] border-[#2A3E3B] text-[#F4F0E7]'
            }`}>
              <span className="text-xs font-mono text-[#53605E] dark:text-[#A8BCB9] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
                <span>القيمة في هذا الموضع:</span>
              </span>
              <span className="font-mono font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                {currentValue}
              </span>
            </div>
          )}

          {/* Section 1: ماذا يعني هذا المصطلح؟ */}
          <div className={`p-3.5 rounded-[8px] border space-y-1.5 ${
            isLight 
              ? 'bg-[#FAF8F2] border-[#E8E2D6]' 
              : 'bg-[#182928] border-[#263B39]'
          }`}>
            <div className="flex items-center gap-1.5 text-xs font-bold font-heading text-[#1A5C5C] dark:text-[#79A9A0]">
              <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
              <span>ماذا يعني هذا المصطلح؟</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#2C3836] dark:text-[#D1DDD9] font-sans-arabic">
              {meaning}
            </p>
          </div>

          {/* Section 2: كيف توصلنا إلى هذه النتيجة؟ */}
          <div className={`p-3.5 rounded-[8px] border space-y-1.5 ${
            isLight 
              ? 'bg-[#FAF8F2] border-[#E8E2D6]' 
              : 'bg-[#182928] border-[#263B39]'
          }`}>
            <div className="flex items-center gap-1.5 text-xs font-bold font-heading text-[#8C6B37] dark:text-[#C5A16A]">
              <Calculator className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A] shrink-0" />
              <span>كيف توصلنا إلى هذه النتيجة؟</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#2C3836] dark:text-[#D1DDD9] font-sans-arabic">
              {howCalculated}
            </p>

            {/* Concise Formula Line if present */}
            {formula && (
              <div className="pt-1.5">
                <div className={`py-1 px-2.5 rounded-[6px] font-mono text-[11px] dir-ltr text-center select-all border ${
                  isLight 
                    ? 'bg-[#EFECE2]/70 text-[#1A5C5C] border-[#DED8C9]' 
                    : 'bg-[#0E1A19] text-[#79A9A0] border-[#263836]'
                }`}>
                  {formula}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer: Close Button & Esc Hint */}
        <div className={`p-3.5 sm:p-4 border-t shrink-0 flex items-center justify-between gap-3 ${
          isLight ? 'border-[#E8E2D6] bg-[#F7F4EA]/40' : 'border-[#263836] bg-[#0E1A19]/40'
        }`}>
          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono hidden sm:inline">
            اضغط Esc للإغلاق
          </span>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-white text-xs font-bold transition-colors cursor-pointer text-center mr-auto sm:mr-0"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>,
    overlayRoot
  );
};
