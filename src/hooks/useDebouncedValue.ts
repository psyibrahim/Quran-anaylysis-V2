import { useState, useEffect } from 'react';

/**
 * خطاف مخصص لتأخير اعتماد القيمة (Debouncing).
 * يضمن بقاء حقل الإدخال النصي سريعاً وفورياً بنسبة 100% أثناء الكتابة،
 * بينما يؤجل العمليات الحسابية أو التصفية الثقيلة حتى يتوقف المستخدم عن الكتابة
 * للمدة المحددة (افتراضياً 300 مللي ثانية).
 *
 * @param value القيمة المدخلة الفورية (النص المكتوب)
 * @param delay مدة التأخير بالمللي ثانية (افتراضياً 300ms)
 * @returns القيمة المعتمدة بعد انقضاء مدة التأخير
 */
export function useDebouncedValue<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}
