import React, { useState, useMemo } from 'react';
import { 
  MutashabihatGroup, 
  ReviewRecord, 
  ReviewStatus, 
  REVIEW_STATUS_LABELS, 
  REVIEW_STATUS_COLORS 
} from '../../types/mutashabihat';
import { 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Calendar, 
  BookOpen, 
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileEdit
} from 'lucide-react';
import { updateReviewRecord, recordReviewSession } from '../../utils/mutashabihatStorage';
import { formatSurahName } from '../../utils/arabic';

interface MutashabihatReviewTrackerProps {
  groups: MutashabihatGroup[];
  reviews: Record<string, ReviewRecord>;
  onOpenGroup: (group: MutashabihatGroup) => void;
  onReviewsUpdated: () => void;
}

export const MutashabihatReviewTracker: React.FC<MutashabihatReviewTrackerProps> = ({
  groups,
  reviews,
  onOpenGroup,
  onReviewsUpdated
}) => {
  const [filterStatus, setFilterStatus] = useState<ReviewStatus | 'all'>('all');
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);

  // Group items by status
  const groupsWithReview = useMemo(() => {
    return groups.map(g => ({
      group: g,
      review: reviews[g.id] || {
        groupId: g.id,
        status: 'not_started' as ReviewStatus,
        reviewCount: 0,
        errorCount: 0,
        notes: '',
        history: []
      }
    }));
  }, [groups, reviews]);

  const filteredItems = useMemo(() => {
    if (filterStatus === 'all') return groupsWithReview;
    return groupsWithReview.filter(item => item.review.status === filterStatus);
  }, [groupsWithReview, filterStatus]);

  // Statistics
  const stats = useMemo(() => {
    let mastered = 0;
    let inProgress = 0;
    let needsReinforce = 0;
    let notStarted = 0;
    let reviewLater = 0;

    for (const item of groupsWithReview) {
      if (item.review.status === 'mastered') mastered++;
      else if (item.review.status === 'in_progress') inProgress++;
      else if (item.review.status === 'needs_reinforcement') needsReinforce++;
      else if (item.review.status === 'review_later') reviewLater++;
      else notStarted++;
    }

    return { mastered, inProgress, needsReinforce, notStarted, reviewLater, total: groupsWithReview.length };
  }, [groupsWithReview]);

  const handleStatusChange = (groupId: string, newStatus: ReviewStatus) => {
    recordReviewSession(groupId, newStatus, `تغيير الحالة إلى ${REVIEW_STATUS_LABELS[newStatus]}`);
    onReviewsUpdated();
  };

  const handleNextDateChange = (groupId: string, dateStr: string) => {
    updateReviewRecord(groupId, { nextReviewDate: dateStr });
    onReviewsUpdated();
  };

  return (
    <div className="w-full space-y-3.5 font-sans-arabic">
      {/* Overview Metric Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`p-2.5 sm:p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
            filterStatus === 'all'
              ? 'bg-[#F1ECE0] dark:bg-[#1A2826] border-[#1A5C5C] dark:border-[#C5A16A] shadow-2xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F]'
          }`}
        >
          <span className="text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC]">إجمالي المجموعات</span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {stats.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('mastered')}
          className={`p-2.5 sm:p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
            filterStatus === 'mastered'
              ? 'bg-emerald-500/15 dark:bg-emerald-950/40 border-emerald-600/40 dark:border-emerald-700/60 shadow-2xs'
              : 'bg-emerald-500/10 dark:bg-emerald-950/20 border-emerald-600/25 dark:border-emerald-800/30'
          }`}
        >
          <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold">متقنة (محفوظة)</span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
            {stats.mastered}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('in_progress')}
          className={`p-2.5 sm:p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
            filterStatus === 'in_progress'
              ? 'bg-amber-500/15 dark:bg-amber-950/40 border-amber-600/40 dark:border-amber-700/60 shadow-2xs'
              : 'bg-amber-500/10 dark:bg-amber-950/20 border-amber-600/25 dark:border-amber-800/30'
          }`}
        >
          <span className="text-[11px] text-amber-800 dark:text-amber-300 font-bold">قيد المراجعة</span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300 mt-0.5">
            {stats.inProgress}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('needs_reinforcement')}
          className={`p-2.5 sm:p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
            filterStatus === 'needs_reinforcement'
              ? 'bg-rose-500/15 dark:bg-rose-950/40 border-rose-600/40 dark:border-rose-700/60 shadow-2xs'
              : 'bg-rose-500/10 dark:bg-rose-950/20 border-rose-600/25 dark:border-rose-800/30'
          }`}
        >
          <span className="text-[11px] text-rose-800 dark:text-rose-300 font-bold">تحتاج تثبيتاً</span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-800 dark:text-rose-300 mt-0.5">
            {stats.needsReinforce}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('not_started')}
          className={`p-2.5 sm:p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
            filterStatus === 'not_started'
              ? 'bg-[#F1ECE0] dark:bg-[#1A2826] border-[#DED8C9] dark:border-[#33433F] shadow-2xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F]'
          }`}
        >
          <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-medium">لم تبدأ</span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
            {stats.notStarted}
          </div>
        </button>
      </div>

      {/* List of groups under review */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] text-xs sm:text-sm">
            لا توجد مجموعات ضمن هذه الفئة حالياً.
          </div>
        ) : (
          filteredItems.map(({ group, review }) => {
            const isExpanded = expandedGroupId === group.id;

            return (
              <div 
                key={group.id}
                className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-3.5 sm:p-4 shadow-2xs space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[10px] px-2 py-0.5 rounded-[4px] font-bold border ${REVIEW_STATUS_COLORS[review.status].bg} ${REVIEW_STATUS_COLORS[review.status].text} ${REVIEW_STATUS_COLORS[review.status].border}`}>
                        {REVIEW_STATUS_LABELS[review.status]}
                      </span>
                      <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                        مرات المراجعة: {review.reviewCount || 0} · التنبيهات: {review.errorCount || 0}
                      </span>
                      {review.lastReviewedAt && (
                        <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                          (آخر مراجعة: {new Date(review.lastReviewedAt).toLocaleDateString('ar-EG')})
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm sm:text-base text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
                      {group.title}
                    </h4>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-quran truncate mt-0.5 leading-relaxed">
                      « {group.commonPhrase} » عبر {group.occurrences.length} مواضع
                    </p>
                  </div>

                  {/* Actions & Status Dropdown */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <select
                      aria-label="تحديث حالة المراجعة لهذه المجموعة"
                      value={review.status}
                      onChange={(e) => handleStatusChange(group.id, e.target.value as ReviewStatus)}
                      className="px-2.5 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-medium outline-none"
                    >
                      <option value="not_started">لم تبدأ</option>
                      <option value="in_progress">قيد المراجعة</option>
                      <option value="needs_reinforcement">تحتاج إلى تثبيت</option>
                      <option value="mastered">متقنة</option>
                      <option value="review_later">مراجعة لاحقة</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onOpenGroup(group)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#B8935F]/20 dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>المقارنة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedGroupId(isExpanded ? null : group.id)}
                      className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] cursor-pointer"
                      title={isExpanded ? 'طي التفاصيل' : 'عرض التفاصيل وسجل المحاولات'}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Details & History */}
                {isExpanded && (
                  <div className="pt-2.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-3 text-xs">
                    {/* Occurrences list */}
                    <div>
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block mb-1.5">
                        المواضع القرآنية المرتبطة:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {group.occurrences.map((loc, idx) => (
                          <div key={idx} className="p-2 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F]/70">
                            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                              {formatSurahName(loc.surahName)} · آية {loc.verseNumber} (جزء {loc.juz})
                            </span>
                            <p className="font-quran text-[#0F1419] dark:text-[#F4F0E7] truncate mt-0.5 leading-relaxed">
                              {loc.textUthmani}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Schedule next review */}
                    <div className="flex items-center gap-2 pt-1">
                      <Calendar className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96]" />
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">موعد المراجعة القادمة:</span>
                      <input
                        type="date"
                        value={review.nextReviewDate || ''}
                        onChange={(e) => handleNextDateChange(group.id, e.target.value)}
                        className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs outline-none"
                      />
                    </div>

                    {/* Review History */}
                    {review.history && review.history.length > 0 && (
                      <div>
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block mb-1">
                          سجل الجلسات والمحاولات الأخيرة:
                        </span>
                        <div className="space-y-1 max-h-[120px] overflow-y-auto">
                          {review.history.slice(0, 5).map((h, hIdx) => (
                            <div key={hIdx} className="p-1.5 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 flex items-center justify-between text-[11px]">
                              <span className="text-[#0F1419] dark:text-[#F4F0E7]">{h.action}</span>
                              <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono">
                                {new Date(h.date).toLocaleDateString('ar-EG')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
