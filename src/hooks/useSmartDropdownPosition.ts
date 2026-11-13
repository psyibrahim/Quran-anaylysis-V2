import { useState, useEffect, useCallback, RefObject } from 'react';

export interface SmartPositionOptions {
  preferredPlacement?: 'bottom' | 'top';
  estimatedHeight?: number;
  offset?: number;
  minHeight?: number;
  viewportMargin?: number;
}

export interface SmartPositionResult {
  placement: 'bottom' | 'top';
  maxHeight: number;
  updatePosition: () => void;
}

/**
 * هوك ذكي لحساب موضع القوائم المنبثقة (Dropdowns / Popovers) بالنسبة للشاشة الفعلية:
 * 1. يتحقق من المساحة المتاحة أسفل وأعلى العنصر المشغّل (Trigger).
 * 2. إذا لم تكن هناك مساحة كافية أسفله وكانت المساحة أعلاه أكبر: يقلب القائمة لتفتح لأعلى تلقائياً.
 * 3. يضبط أقصى ارتفاع (maxHeight) بحيث لا تتجاوز القائمة حدود الشاشة إطلاقاً.
 * 4. يضمن بقاء رأس القائمة ومحتواها قابلاً للتمرير والوصول في كافة مستويات التكبير والشاشات.
 */
export function useSmartDropdownPosition(
  triggerRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  options: SmartPositionOptions = {}
): SmartPositionResult {
  const {
    preferredPlacement = 'bottom',
    estimatedHeight = 360,
    offset = 8,
    minHeight = 160,
    viewportMargin = 12
  } = options;

  const [placement, setPlacement] = useState<'bottom' | 'top'>(preferredPlacement);
  const [maxHeight, setMaxHeight] = useState<number>(estimatedHeight);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;

    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;

    // المساحة المتاحة أسفل وأعلى العنصر مع طرح هوامش الأمان
    const spaceBelow = Math.max(0, viewportHeight - rect.bottom - offset - viewportMargin);
    const spaceAbove = Math.max(0, rect.top - offset - viewportMargin);

    let chosenPlacement: 'bottom' | 'top' = preferredPlacement;

    if (preferredPlacement === 'bottom') {
      // إذا كانت المساحة بالأسفل أقل من الارتفاع المقدر، وكانت المساحة بالأعلى أكبر: افتح لأعلى
      if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
        chosenPlacement = 'top';
      } else {
        chosenPlacement = 'bottom';
      }
    } else {
      // إذا كانت المساحة بالأعلى أقل من الارتفاع المقدر، وكانت المساحة بالأسفل أكبر: افتح لأسفل
      if (spaceAbove < estimatedHeight && spaceBelow > spaceAbove) {
        chosenPlacement = 'bottom';
      } else {
        chosenPlacement = 'top';
      }
    }

    const availableSpace = chosenPlacement === 'bottom' ? spaceBelow : spaceAbove;
    // تقييد الارتفاع ليتطابق مع المساحة المتاحة تماماً دون تجاوز الشاشة
    const clampedHeight = Math.max(minHeight, Math.min(availableSpace, estimatedHeight));

    setPlacement(chosenPlacement);
    setMaxHeight(clampedHeight);
  }, [triggerRef, preferredPlacement, estimatedHeight, offset, minHeight, viewportMargin]);

  useEffect(() => {
    if (!isOpen) return;

    // تحديث فوري عند الفتح
    updatePosition();

    // تحديث عند تغيير حجم النافذة أو التكبير أو التمرير
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  return { placement, maxHeight, updatePosition };
}
