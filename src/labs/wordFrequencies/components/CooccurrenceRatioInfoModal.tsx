import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import { Modal } from '../../../components/overlay/Modal';

export interface CooccurrenceRatioInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CooccurrenceRatioInfoModal: React.FC<CooccurrenceRatioInfoModalProps> = ({
  isOpen,
  onClose,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="2xl"
      ariaLabel="ما معنى أن نسبة التلازم هناك نسبتين؟ ولماذا ليس هناك نسبة واحدة؟"
      className="bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
    >
      {/* رأس النافذة */}
      <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="flex items-start gap-2.5 min-w-0">
          <HelpCircle className="w-5 h-5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A]">
              توضيح مقياس نسبة التلازم
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
              ما معنى أن نسبة التلازم هناك نسبتين؟ ولماذا ليس هناك نسبة واحدة؟
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة شرح نسبة التلازم"
          className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* محتوى الشرح */}
      <div
        className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs sm:text-sm leading-relaxed"
        data-testid="cooccurrence-ratio-info-modal-body"
      >
        <p className="text-[#53605E] dark:text-[#B7C1BC]">
          في عمود <strong className="text-[#0F1419] dark:text-[#F4F0E7]">نسبة التلازم</strong>{' '}
          (مثل:{' '}
          <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold">
            40% (12.5% تلازم)
          </span>
          ) يظهر رقمان لأن كلًّا منهما يقيس زاوية مختلفة من العلاقة بين الكلمتين:
        </p>

        {/* 1. معنى النسبتين */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            1. معنى النسبتين
          </h3>

          <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-2">
            <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              النسبة الأولى (خارج القوس): نسبة تغطية الكلمة المرجعية
            </div>
            <div className="rounded-[4px] bg-[#FFFFFF] dark:bg-[#121C1B] border border-[#E8E2D6] dark:border-[#23302D] px-3 py-2 font-mono text-xs text-center text-[#1A5C5C] dark:text-[#C5A16A]">
              (عدد الآيات المشتركة ÷ إجمالي آيات الكلمة التي تبحث عنها) × 100
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">سؤالها:</strong>{' '}
              من بين جميع الآيات التي وردت فيها كلمتي المرجعية، ما نسبة الآيات التي ظهرت معها هذه الكلمة؟
            </p>
          </div>

          <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-2">
            <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              النسبة الثانية (داخل القوس — تلازم): نسبة التلازم المتبادل (معامل جاكارد)
            </div>
            <div className="rounded-[4px] bg-[#FFFFFF] dark:bg-[#121C1B] border border-[#E8E2D6] dark:border-[#23302D] px-3 py-2 font-mono text-xs text-center text-[#1A5C5C] dark:text-[#C5A16A]">
              (عدد الآيات المشتركة ÷ إجمالي الآيات التي وردت فيها الكلمة الأولى أو الثانية دون تكرار المشترك) × 100
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">سؤالها:</strong>{' '}
              إلى أي مدى يختصّ هذان اللفظان بالظهور معاً مقارنةً بانتشار كلٍّ منهما منفرداً في بقية القرآن؟
            </p>
          </div>
        </section>

        {/* 2. لماذا لا تكفي نسبة واحدة؟ */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            2. لماذا لا تكفي نسبة واحدة؟
          </h3>

          <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-2.5 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                لماذا لا تكفي النسبة الأولى وحدها؟
              </div>
              <p className="text-[#53605E] dark:text-[#B7C1BC]">
                افترض أنك تبحث عن كلمة وردت في <strong className="text-[#0F1419] dark:text-[#F4F0E7]">10 آيات</strong> فقط،
                وشاركتها كلمة شائعة جداً وردت في <strong className="text-[#0F1419] dark:text-[#F4F0E7]">500 آية</strong> في{' '}
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">8 آيات</strong>:
              </p>
              <ul className="list-disc pr-5 space-y-1 text-[#53605E] dark:text-[#B7C1BC]">
                <li>
                  النسبة الأولى ستكون عالية جداً:{' '}
                  <span className="font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    8 ÷ 10 = 80%
                  </span>
                </li>
                <li>
                  لكن هذا لا يعني وجود تلازم خاص بينهما؛ لأن الكلمة الثانية ظهرت في{' '}
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">492 آية أخرى</strong> بدون كلمتك!
                </li>
                <li>
                  هنا تكشف <strong className="text-[#0F1419] dark:text-[#F4F0E7]">النسبة الثانية (التلازم)</strong> الحقيقة:{' '}
                  <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    8 ÷ (10 + 500 − 8) ≈ 1.6%
                  </span>{' '}
                  فقط.
                </li>
              </ul>
            </div>

            <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-1">
              <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                ولماذا لا تكفي النسبة الثانية وحدها؟
              </div>
              <p className="text-[#53605E] dark:text-[#B7C1BC]">
                لأن النسبة الثانية تنخفض تلقائياً إذا كان أحد اللفظين أوسع انتشاراً من الآخر، فلا تخبرك مباشرةً عن
                حصة كلمتك المرجعية وحدها من هذا الاشتراك؛ بينما النسبة الأولى تعطيك فوراً:{' '}
                <em>كم في المئة من آيات كلمتك حضرت فيها الكلمة المقابلة؟</em>
              </p>
            </div>
          </div>
        </section>

        {/* 3. كيف تقرؤهما معاً؟ */}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            3. كيف تقرؤهما معاً؟
          </h3>

          <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
            <div>
              • <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الأولى عالية + الثانية عالية:</strong>{' '}
              تلازم حقيقي ووثيق في الاتجاهين (مثل الألفاظ المتقابلة التي لا تكاد تُذكر إحداهما إلا مع الأخرى).
            </div>
            <div>
              • <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الأولى عالية + الثانية منخفضة:</strong>{' '}
              الكلمة المقترنة تصحب كلمتك كثيراً، لكنها كثيرة الورود في سياقات أخرى بعيداً عنها.
            </div>
            <div>
              • ويمكنك عبر زر الترتيب في الأعلى اختيار{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">«أعلى نسبة تلازم»</strong>{' '}
              للترتيب حسب النسبة الثانية (المتبادلة) عندما تريد استخراج أخصّ الأزواج تلازماً وتحييد الكلمات الكثيرة الشيوع.
            </div>
          </div>
        </section>
      </div>

      {/* التذييل */}
      <div className="shrink-0 flex items-center justify-end px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};
