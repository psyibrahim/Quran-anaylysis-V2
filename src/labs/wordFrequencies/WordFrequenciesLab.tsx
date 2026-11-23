import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  GitCompareArrows,
  SlidersHorizontal,
  BarChart2,
  Lock,
  RotateCcw,
  Undo2,
  X,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { formatSurahName } from '../../utils/arabic';
import {
  BuiltInFrequencyRelationType,
  FrequencyLevel,
  OrthographicPolicyConfig,
  Riwayah,
  WordFrequencyRecord,
  WordOccurrence,
} from './types';
import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  buildPolicyId,
  isSamePolicy,
} from './orthographicPolicy';
import {
  getOccurrencesForKey,
} from './repositoryBuilder';
import {
  DEFAULT_RELATION_REGISTRY,
  findFrequencyRelations,
} from './relationMatcher';
import { DISABLED_LEXICAL_LEMMA_PROVIDER } from './lexicalProvider';
import {
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
} from './corpusLoader';
import {
  computeFrequencyDistribution,
  describeActivePolicyHuman,
  resolveSelectedKeyAcrossSwitch,
  searchRepositoryRecords,
} from './labQueries';
import { NormalizationOptionsControl } from './components/NormalizationOptionsControl';

export type WordFrequenciesSubTab =
  | 'overview'
  | 'explorer'
  | 'relations'
  | 'normalization';

export interface WordFrequenciesLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

const SUB_TABS: ReadonlyArray<{
  id: WordFrequenciesSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'نظرة عامة', icon: BarChart2 },
  { id: 'explorer', label: 'مستكشف الكلمات', icon: Search },
  { id: 'relations', label: 'العلاقات الترددية', icon: GitCompareArrows },
  { id: 'normalization', label: 'إعدادات التطبيع', icon: SlidersHorizontal },
];

const OCCURRENCES_PER_PAGE = 25;

export const WordFrequenciesLab: React.FC<WordFrequenciesLabProps> = ({
  onOpenInReader,
}) => {
  const { activeMushaf, setActiveMushaf, surahs } = useQuranCorpus();

  // ربط الرواية بالمصحف النشط لمنع أي تعارض مع القارئ أو الملاحة العامة
  const riwayah: Riwayah = activeMushaf === 'madani' ? 'warsh' : 'hafs';

  const [level, setLevel] = useState<FrequencyLevel>('orthographic');
  const [subTab, setSubTab] = useState<WordFrequenciesSubTab>('overview');

  // سياسات مستقلة تماماً لكل رواية، مع سجل للسياسة السابقة للعودة إليها بضغطة واحدة
  const [policyByRiwayah, setPolicyByRiwayah] = useState<
    Record<Riwayah, OrthographicPolicyConfig>
  >({
    hafs: { ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY },
    warsh: { ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY },
  });
  const [previousPolicyByRiwayah, setPreviousPolicyByRiwayah] = useState<
    Record<Riwayah, OrthographicPolicyConfig | null>
  >({
    hafs: null,
    warsh: null,
  });

  // حالة البحث والاستكشاف والعلاقات
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [occurrencesPage, setOccurrencesPage] = useState(1);
  const [topWordsLimit, setTopWordsLimit] = useState(25);
  const [relationType, setRelationType] =
    useState<BuiltInFrequencyRelationType>('equal');
  const [relationSearchQuery, setRelationSearchQuery] = useState('');
  const [relationMatchesLimit, setRelationMatchesLimit] = useState(50);
  const [collisionListLimit, setCollisionListLimit] = useState(20);

  const activePolicy = policyByRiwayah[riwayah];
  const previousPolicy = previousPolicyByRiwayah[riwayah];
  const activePolicyId = useMemo(
    () => buildPolicyId(activePolicy),
    [activePolicy]
  );

  // بناء/استدعاء المستودعات مباشرة من النواة الإحصائية
  const graphicRepo = useMemo(
    () => getSharedGraphicRepository(riwayah),
    [riwayah]
  );

  const orthographicRepo = useMemo(
    () => getSharedOrthographicRepository(riwayah, activePolicy),
    [riwayah, activePolicy]
  );

  const activeRepo = level === 'graphic' ? graphicRepo : orthographicRepo;

  // إعادة مطابقة الكلمة المختارة بأمان عند تبديل الرواية أو المستوى أو السياسة لمنع أي نتائج متقادمة
  useEffect(() => {
    setOccurrencesPage(1);
    setRelationMatchesLimit(50);
    setSelectedKey(prev => resolveSelectedKeyAcrossSwitch(prev, activeRepo));
  }, [activeRepo]);

  // إعادة تصفير حد مجموعات التصادم عند تغيير الرواية أو السياسة
  useEffect(() => {
    setCollisionListLimit(20);
  }, [riwayah, activePolicyId]);

  const surahNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of surahs) {
      map.set(s.number, formatSurahName(s.name));
    }
    return map;
  }, [surahs]);

  const distribution = useMemo(
    () => computeFrequencyDistribution(activeRepo),
    [activeRepo]
  );

  const explorerResults = useMemo(
    () => searchRepositoryRecords(activeRepo, searchQuery, 50),
    [activeRepo, searchQuery]
  );

  const selectedRecord: WordFrequencyRecord | null = useMemo(() => {
    if (!selectedKey) return null;
    return activeRepo.recordsByKey.get(selectedKey) ?? null;
  }, [activeRepo, selectedKey]);

  const selectedOccurrences: readonly WordOccurrence[] = useMemo(() => {
    if (!selectedRecord) return [];
    return getOccurrencesForKey(activeRepo, selectedRecord.key);
  }, [activeRepo, selectedRecord]);

  const totalOccurrencePages = Math.max(
    1,
    Math.ceil(selectedOccurrences.length / OCCURRENCES_PER_PAGE)
  );
  const safeOccurrencesPage = Math.min(occurrencesPage, totalOccurrencePages);
  const paginatedOccurrences = useMemo(() => {
    const start = (safeOccurrencesPage - 1) * OCCURRENCES_PER_PAGE;
    return selectedOccurrences.slice(start, start + OCCURRENCES_PER_PAGE);
  }, [selectedOccurrences, safeOccurrencesPage]);

  const relationSearchResults = useMemo(
    () => searchRepositoryRecords(activeRepo, relationSearchQuery, 12),
    [activeRepo, relationSearchQuery]
  );

  const relationResult = useMemo(() => {
    if (!selectedRecord) return null;
    return findFrequencyRelations(
      activeRepo,
      selectedRecord.key,
      relationType,
      DEFAULT_RELATION_REGISTRY
    );
  }, [activeRepo, selectedRecord, relationType]);

  const humanPolicyRows = useMemo(
    () => describeActivePolicyHuman(activePolicy),
    [activePolicy]
  );

  const isDefaultPolicy =
    level === 'orthographic' &&
    isSamePolicy(activePolicy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  const handleSelectRiwayah = (nextRiwayah: Riwayah) => {
    setActiveMushaf(nextRiwayah === 'warsh' ? 'madani' : 'kufi');
  };

  const handleApplyPolicy = (nextPolicy: OrthographicPolicyConfig) => {
    if (level !== 'orthographic') {
      setLevel('orthographic');
    }
    if (isSamePolicy(nextPolicy, activePolicy)) return;
    setPreviousPolicyByRiwayah(prev => ({
      ...prev,
      [riwayah]: { ...activePolicy },
    }));
    setPolicyByRiwayah(prev => ({
      ...prev,
      [riwayah]: { ...nextPolicy },
    }));
  };

  const handleRevertToPreviousPolicy = () => {
    if (!previousPolicy) return;
    const currentSnapshot = { ...activePolicy };
    setLevel('orthographic');
    setPolicyByRiwayah(prev => ({
      ...prev,
      [riwayah]: { ...previousPolicy },
    }));
    setPreviousPolicyByRiwayah(prev => ({
      ...prev,
      [riwayah]: currentSnapshot,
    }));
  };

  const handleResetDefaultOrthographic = () => {
    setLevel('orthographic');
    handleApplyPolicy({ ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY });
  };

  const handleInspectWord = (
    key: string,
    targetTab: WordFrequenciesSubTab = 'explorer'
  ) => {
    setSelectedKey(key);
    setOccurrencesPage(1);
    setRelationMatchesLimit(50);
    setSubTab(targetTab);
  };

  const riwayahLabel =
    riwayah === 'hafs' ? 'حفص عن عاصم (الكوفي)' : 'ورش عن نافع (المدني)';
  const levelLabel =
    level === 'graphic' ? 'السطحي الرسومي' : 'السطحي الإملائي';

  return (
    <div className="space-y-5 w-full max-w-full min-w-0" dir="rtl">
      {/* الترويسة وشريط التحكم المنهجي */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-lg sm:text-xl font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              مختبر الترددات القرآنية
            </h1>
            <p className="text-xs sm:text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              إحصاء وتدقيق ترددات كلمات القرآن الكريم ومواضعها وعلاقاتها العددية ضمن نطاق الرواية والمستوى النشطين.
            </p>
          </div>

          {/* أداة خيارات التطبيع المستقلة */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <NormalizationOptionsControl
              riwayah={riwayah}
              graphicRepository={graphicRepo}
              appliedPolicy={activePolicy}
              previousPolicy={previousPolicy}
              onApplyPolicy={handleApplyPolicy}
              onRevertToPrevious={handleRevertToPreviousPolicy}
              buttonLabel="خيارات التطبيع"
              compact
            />
          </div>
        </div>

        {/* شريط المحددات: الرواية + المستوى + إشعار المستوى المعجمي المعطل */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#DED8C9]/70 dark:border-[#235251]/70">
          {/* تبديل الرواية */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] ml-1">
              الرواية:
            </span>
            <div
              role="group"
              aria-label="اختيار الرواية"
              className="inline-flex rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0]/70 dark:bg-[#101817] p-0.5"
            >
              <button
                type="button"
                onClick={() => handleSelectRiwayah('hafs')}
                aria-pressed={riwayah === 'hafs'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'hafs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                حفص (الكوفي)
              </button>
              <button
                type="button"
                onClick={() => handleSelectRiwayah('warsh')}
                aria-pressed={riwayah === 'warsh'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'warsh'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                ورش (المدني)
              </button>
            </div>
          </div>

          <span className="hidden sm:inline text-[#DED8C9] dark:text-[#235251]">|</span>

          {/* تبديل المستوى السطحي */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] ml-1">
              المستوى:
            </span>
            <div
              role="group"
              aria-label="اختيار المستوى السطحي"
              className="inline-flex flex-wrap rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0]/70 dark:bg-[#101817] p-0.5"
            >
              <button
                type="button"
                onClick={() => setLevel('graphic')}
                aria-pressed={level === 'graphic'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  level === 'graphic'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                اللفظي الرسومي
              </button>
              <button
                type="button"
                onClick={() => setLevel('orthographic')}
                aria-pressed={level === 'orthographic'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  level === 'orthographic'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                اللفظي الإملائي
              </button>
              <button
                type="button"
                disabled
                aria-disabled="true"
                title={DISABLED_LEXICAL_LEMMA_PROVIDER.reason}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-xs font-medium text-[#7B8885] dark:text-[#8B9B96] opacity-65 cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>المعجمي (معطّل)</span>
              </button>
            </div>
          </div>
        </div>

        {/* سطر توثيق الحالة النشطة حالياً بلا تكديس */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC] pt-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>النطاق النشط: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{riwayahLabel}</strong></span>
            <span>·</span>
            <span>المستوى: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{levelLabel}</strong></span>
            {level === 'orthographic' && (
              <>
                <span>·</span>
                <span>
                  السياسة:{' '}
                  <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                    {isDefaultPolicy ? 'الافتراضية المحافظة (دون تصادمات)' : 'مخصصة'}
                  </strong>
                </span>
              </>
            )}
          </div>
          <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
            المستوى المعجمي معطّل لعدم توفر معجم صرفي موثق · لا تُستخدم تجميعات جذرية
          </div>
        </div>
      </header>

      {/* التبويبات الأربعة الداخلية للمختبر */}
      <nav
        aria-label="أقسام مختبر الترددات القرآنية"
        className="flex flex-wrap items-center gap-1.5 border-b border-[#DED8C9] dark:border-[#235251] pb-2.5"
      >
        {SUB_TABS.map(tab => {
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                  : 'bg-[#FAF8F2] dark:bg-[#122B2A]/60 text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#235251] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <tab.icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isActive ? 'text-[#C5A16A]' : 'text-[#B8935F]'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* أ. نظرة عامة */}
      {subTab === 'overview' && (
        <section className="space-y-5" aria-label="نظرة عامة">
          {/* مؤشرات المستودع النشط */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 space-y-1">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                إجمالي الكلمات في الرواية
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {activeRepo.totalWords.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                {activeRepo.registry.totalAyahs.toLocaleString('en-US')} آية · ثابت لا يتغير بالتطبيع
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 space-y-1">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                الكلمات المميزة ({level === 'graphic' ? 'الرسومية' : 'الإملائية'})
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                {activeRepo.uniqueKeysCount.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                {level === 'orthographic'
                  ? `من أصل ${graphicRepo.uniqueKeysCount.toLocaleString('en-US')} صيغة رسومية`
                  : 'مفتاح مستقل لكل صورة رسمية دون التشكيل'}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 space-y-1">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                الورود المنفرد (مرة واحدة)
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {distribution.hapaxCount.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono tabular-nums">
                {distribution.hapaxPct.toFixed(1)}% من الصيغ المميزة
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 space-y-1">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                {level === 'orthographic' ? 'مجموعات الدمج النشطة' : 'تركّز العشر الأوائل'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {level === 'orthographic'
                  ? activeRepo.collisionGroups.length.toLocaleString('en-US')
                  : `${distribution.top10SharePct.toFixed(1)}%`}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                {level === 'orthographic'
                  ? 'مفاتيح جمعت صيغتين رسوميتين أو أكثر'
                  : 'من مجموع كلمات المصحف الكلي'}
              </div>
            </div>
          </div>

          {/* ملخص توزيع التكرارات */}
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/40 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                توزيع الكلمات حسب شرائح التكرار
              </h2>
              <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                مجموع الصيغ: {distribution.uniqueWordsCount.toLocaleString('en-US')} · مجموع المواضع:{' '}
                {distribution.totalWords.toLocaleString('en-US')}
              </span>
            </div>

            <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#235251] rounded-[6px] bg-[#FFFFFF] dark:bg-[#101817]">
              <table className="w-full min-w-[500px] text-right border-collapse text-xs">
                <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]">
                  <tr>
                    <th className="py-2 px-3 font-semibold">الشريحة</th>
                    <th className="py-2 px-3 font-semibold">مدى التكرار</th>
                    <th className="py-2 px-3 font-semibold">عدد الكلمات المميزة</th>
                    <th className="py-2 px-3 font-semibold">النسبة من المفردات</th>
                    <th className="py-2 px-3 font-semibold">مجموع المواضع</th>
                    <th className="py-2 px-3 font-semibold">التمثيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {distribution.buckets.map(bucket => (
                    <tr key={bucket.id} className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/50">
                      <td className="py-2 px-3 font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                        {bucket.labelAr}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {bucket.rangeLabel}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {bucket.uniqueWordsCount.toLocaleString('en-US')}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {bucket.shareOfUniquePct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {bucket.totalOccurrences.toLocaleString('en-US')} ({bucket.shareOfOccurrencesPct.toFixed(1)}%)
                      </td>
                      <td className="py-2 px-3 w-36">
                        <div className="h-2 w-full rounded-[3px] bg-[#EFECE2] dark:bg-[#1A2E2C] overflow-hidden">
                          <div
                            className="h-full bg-[#1A5C5C] dark:bg-[#C5A16A]"
                            style={{ width: `${Math.min(100, Math.max(2, bucket.shareOfUniquePct))}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* جدول أكثر الكلمات وروداً */}
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/40 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                أكثر الكلمات وروداً في المستودع النشط
              </h2>
              <div className="flex items-center gap-2 text-xs">
                {[25, 50, 100].map(cap => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => setTopWordsLimit(cap)}
                    className={`px-2.5 py-1 rounded-[5px] font-mono tabular-nums cursor-pointer ${
                      topWordsLimit === cap
                        ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                        : 'border border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  >
                    {cap}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#235251] rounded-[6px] bg-[#FFFFFF] dark:bg-[#101817]">
              <table className="w-full min-w-[540px] text-right border-collapse text-xs">
                <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]">
                  <tr>
                    <th className="py-2 px-3 font-semibold">#</th>
                    <th className="py-2 px-3 font-semibold">المفتاح الإحصائي</th>
                    <th className="py-2 px-3 font-semibold">التكرار</th>
                    <th className="py-2 px-3 font-semibold">النسبة</th>
                    <th className="py-2 px-3 font-semibold">الصيغ المندرجة</th>
                    <th className="py-2 px-3 font-semibold">استكشاف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {activeRepo.sortedByCountDesc.slice(0, topWordsLimit).map((rec, idx) => {
                    const pct =
                      activeRepo.totalWords > 0
                        ? (rec.count / activeRepo.totalWords) * 100
                        : 0;
                    return (
                      <tr
                        key={rec.key}
                        className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/50"
                      >
                        <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                          {(idx + 1).toLocaleString('en-US')}
                        </td>
                        <td className="py-2 px-3 font-quran text-base font-normal text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                          {rec.key}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {rec.count.toLocaleString('en-US')}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                          {pct.toFixed(2)}%
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                          {rec.rawForms.length.toLocaleString('en-US')} رسم مضبوط
                          {rec.graphicVariants.length > 1
                            ? ` · ${rec.graphicVariants.length.toLocaleString('en-US')} صيغة رسومية`
                            : ''}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleInspectWord(rec.key, 'explorer')}
                              className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                            >
                              المواضع
                            </button>
                            <span className="text-[#DED8C9] dark:text-[#33433F]">·</span>
                            <button
                              type="button"
                              onClick={() => handleInspectWord(rec.key, 'relations')}
                              className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer"
                            >
                              العلاقات
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ب. مستكشف الكلمات */}
      {subTab === 'explorer' && (
        <section className="space-y-4" aria-label="مستكشف الكلمات">
          {/* شريط البحث */}
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="wf-explorer-search"
                className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
              >
                البحث عن كلمة في المستودع النشط ({riwayah === 'hafs' ? 'حفص' : 'ورش'} ·{' '}
                {levelLabel})
              </label>
              <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                يعرض {explorerResults.length.toLocaleString('en-US')} نتيجة مطابقة
              </span>
            </div>

            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#7B8885] absolute right-3 pointer-events-none" />
              <input
                id="wf-explorer-search"
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="اكتب كلمة قرآنية (بتشكيل أو بدون تشكيل) مثل: الله، كتاب، رحمة..."
                className="w-full pr-9 pl-9 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-hidden focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* شريط النتائج السريعة */}
            {explorerResults.length === 0 ? (
              <div className="py-4 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                لم يُعثر على كلمة مطابقة لـ «{searchQuery}» في هذا المستودع.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {explorerResults.slice(0, 25).map(rec => {
                  const isSelected = selectedRecord?.key === rec.key;
                  return (
                    <button
                      key={rec.key}
                      type="button"
                      onClick={() => handleInspectWord(rec.key, 'explorer')}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] border text-right transition-colors cursor-pointer min-w-0 ${
                        isSelected
                          ? 'border-[#1A5C5C] bg-[#1A5C5C] text-white dark:border-[#C5A16A] dark:bg-[#2B7470]'
                          : 'border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]'
                      }`}
                    >
                      <span className="font-quran text-base font-normal truncate">
                        {rec.key}
                      </span>
                      <span
                        className={`text-xs font-mono tabular-nums shrink-0 ${
                          isSelected
                            ? 'text-[#EFECE2]'
                            : 'text-[#1A5C5C] dark:text-[#C5A16A]'
                        }`}
                      >
                        {rec.count.toLocaleString('en-US')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* تفاصيل الكلمة المختارة */}
          {!selectedRecord ? (
            <div className="rounded-[8px] border border-dashed border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2]/60 dark:bg-[#122B2A]/25 p-8 text-center space-y-2">
              <BookOpen className="w-6 h-6 mx-auto text-[#B8935F] opacity-80" />
              <p className="text-sm font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                اختر كلمة من القائمة أعلاه لاستعراض إحصائياتها ومواضعها الكاملة
              </p>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                ستظهر هنا الصيغ الأصلية المندرجة تحت المفتاح، وجدول جميع المواضع مع إمكانية فتح الآية مباشرة في القارئ.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* بطاقة الكلمة المرجعية */}
              <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/60 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      المفتاح الإحصائي المختار ({levelLabel})
                    </div>
                    <div className="font-quran text-3xl sm:text-4xl font-normal text-[#0F1419] dark:text-[#F4F0E7]">
                      {selectedRecord.key}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                        التكرار الدقيق
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {selectedRecord.count.toLocaleString('en-US')}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                        النسبة في الرواية
                      </div>
                      <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                        {((selectedRecord.count / activeRepo.totalWords) * 100).toFixed(3)}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('relations')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-bold border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/10 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <GitCompareArrows className="w-3.5 h-3.5" />
                      <span>استكشاف العلاقات الترددية</span>
                    </button>
                  </div>
                </div>

                {/* توثيق الدمج الإملائي إن وجد */}
                {selectedRecord.isMergedCollision && (
                  <div className="rounded-[6px] border border-[#B45309]/40 bg-[#FBF7EF] dark:bg-[#262118] p-3 text-xs space-y-1">
                    <div className="font-bold text-[#B45309] dark:text-[#F59E0B]">
                      مفتاح مدمج إملائياً: يجمع بين{' '}
                      {selectedRecord.graphicVariants.length.toLocaleString('en-US')} صيغ رسومية
                    </div>
                    {selectedRecord.mergeReasons.length > 0 && (
                      <div className="text-[#53605E] dark:text-[#B7C1BC]">
                        سبب الدمج: {selectedRecord.mergeReasons.join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                {/* الصيغ الرسومية والأصلية المندرجة */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#DED8C9]/70 dark:border-[#235251]/70">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      الصيغ الرسومية المندرجة تحت المفتاح ({selectedRecord.graphicVariants.length.toLocaleString('en-US')})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedRecord.graphicVariants.map(v => (
                        <div
                          key={v.graphicKey}
                          className="px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] flex items-center gap-2"
                        >
                          <span className="font-quran text-base font-normal text-[#0F1419] dark:text-[#F4F0E7]">
                            {v.graphicKey}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            ({v.count.toLocaleString('en-US')})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      الصيغ القرآنية الأصلية بالضبط ({selectedRecord.rawForms.length.toLocaleString('en-US')})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedRecord.rawForms.map(rf => (
                        <div
                          key={rf.rawText}
                          className="px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] flex items-center gap-2"
                        >
                          <span className="font-quran text-base font-normal text-[#0F1419] dark:text-[#F4F0E7]">
                            {rf.rawText}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            ({rf.count.toLocaleString('en-US')})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* جدول مواضع الورود */}
              <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/40 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    مواضع الورود في المصحف ({selectedOccurrences.length.toLocaleString('en-US')})
                  </h3>
                  {totalOccurrencePages > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={safeOccurrencesPage <= 1}
                        onClick={() => setOccurrencesPage(p => Math.max(1, p - 1))}
                        className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="الصفحة السابقة"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        صفحة {safeOccurrencesPage.toLocaleString('en-US')} من{' '}
                        {totalOccurrencePages.toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        disabled={safeOccurrencesPage >= totalOccurrencePages}
                        onClick={() =>
                          setOccurrencesPage(p => Math.min(totalOccurrencePages, p + 1))
                        }
                        className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="الصفحة التالية"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#235251] rounded-[6px] bg-[#FFFFFF] dark:bg-[#101817]">
                  <table className="w-full min-w-[520px] text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">#</th>
                        <th className="py-2 px-3 font-semibold">السورة</th>
                        <th className="py-2 px-3 font-semibold">الآية</th>
                        <th className="py-2 px-3 font-semibold">موضع الكلمة</th>
                        <th className="py-2 px-3 font-semibold">اللفظ القرآني</th>
                        {onOpenInReader && (
                          <th className="py-2 px-3 font-semibold">المصحف</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {paginatedOccurrences.map((occ, idx) => {
                        const rowNumber =
                          (safeOccurrencesPage - 1) * OCCURRENCES_PER_PAGE + idx + 1;
                        const sName =
                          surahNameMap.get(occ.surah) || `سورة ${occ.surah}`;
                        return (
                          <tr
                            key={occ.id}
                            className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/50"
                          >
                            <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                              {rowNumber.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                              <span className="font-mono tabular-nums text-[#7B8885] ml-1">
                                {occ.surah}.
                              </span>
                              {sName}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                              {occ.ayah.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                              الكلمة {occ.wordIndex.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 font-quran text-base font-normal text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap">
                              {occ.rawText}
                            </td>
                            {onOpenInReader && (
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => onOpenInReader(occ.surah, occ.ayah)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  <span>عرض في القارئ</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ج. العلاقات الترددية */}
      {subTab === 'relations' && (
        <section className="space-y-4" aria-label="العلاقات الترددية">
          {/* اختيار الكلمة المرجعية ونوع العلاقة */}
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* البحث السريع عن الكلمة المرجعية */}
              <div className="space-y-2">
                <label
                  htmlFor="wf-relations-search"
                  className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] block"
                >
                  تحديد الكلمة المرجعية
                </label>
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#7B8885] absolute right-3 pointer-events-none" />
                  <input
                    id="wf-relations-search"
                    type="text"
                    value={relationSearchQuery}
                    onChange={e => setRelationSearchQuery(e.target.value)}
                    placeholder="ابحث لاختيار كلمة مرجعية..."
                    className="w-full pr-9 pl-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7] focus:outline-hidden focus:border-[#1A5C5C]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {relationSearchResults.map(rec => {
                    const active = selectedRecord?.key === rec.key;
                    return (
                      <button
                        key={rec.key}
                        type="button"
                        onClick={() => handleInspectWord(rec.key, 'relations')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border text-xs cursor-pointer ${
                          active
                            ? 'border-[#1A5C5C] bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                            : 'border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]'
                        }`}
                      >
                        <span className="font-quran text-sm font-normal">{rec.key}</span>
                        <span className="font-mono tabular-nums opacity-75">
                          ({rec.count.toLocaleString('en-US')})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* اختيار نوع العلاقة الحسابية */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  العلاقة العددية المطلوبة
                </div>
                <div className="space-y-2">
                  {DEFAULT_RELATION_REGISTRY.list().map(def => {
                    const selected = relationType === def.type;
                    return (
                      <button
                        key={def.type}
                        type="button"
                        onClick={() =>
                          setRelationType(def.type as BuiltInFrequencyRelationType)
                        }
                        className={`w-full text-right p-2.5 rounded-[6px] border transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                            : 'border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] hover:border-[#B8935F]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {def.labelAr}
                        </div>
                        <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                          {def.descriptionAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* نتائج العلاقات الحسابية */}
          {!selectedRecord || !relationResult ? (
            <div className="rounded-[8px] border border-dashed border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2]/60 dark:bg-[#122B2A]/25 p-8 text-center space-y-2">
              <Layers className="w-6 h-6 mx-auto text-[#B8935F] opacity-80" />
              <p className="text-sm font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                اختر كلمة مرجعية من القائمة أعلاه لاستخراج علاقات التساوي أو النصف أو الضعف
              </p>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                تُحسب العلاقات عددياً بدقة كاملة داخل {riwayahLabel} وفي المستوى {levelLabel} فقط.
              </p>
            </div>
          ) : (
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/40 p-4 sm:p-5 space-y-4">
              {/* التوضيح الحسابي الصريح */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#235251]">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      الكلمة المرجعية
                    </div>
                    <div className="font-quran text-2xl font-normal text-[#0F1419] dark:text-[#F4F0E7]">
                      {relationResult.targetRecord.key}
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817]">
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      التكرار المرجعي
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {relationResult.targetRecord.count.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817]">
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      التكرار المستهدف
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                      {relationResult.expectedCount !== null
                        ? relationResult.expectedCount.toLocaleString('en-US')
                        : 'غير صحيح عددياً'}
                    </div>
                  </div>
                </div>

                <div className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  عدد الكلمات المطابقة:{' '}
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    {relationResult.matches.length.toLocaleString('en-US')}
                  </strong>
                </div>
              </div>

              {/* حالة النصف الفردي الصارم أو غياب النتائج */}
              {relationType === 'half' &&
              relationResult.targetRecord.count % 2 !== 0 ? (
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] p-4 text-xs sm:text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  التكرار المرجعي للكلمة هو{' '}
                  <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {relationResult.targetRecord.count.toLocaleString('en-US')}
                  </strong>{' '}
                  (عدد فردي)، ونصفه الحسابي{' '}
                  <span className="font-mono tabular-nums">
                    {(relationResult.targetRecord.count / 2).toLocaleString('en-US')}
                  </span>{' '}
                  ليس عدداً صحيحاً؛ لذلك تعيد القاعدة الصارمة{' '}
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">0 نتيجة</strong>{' '}
                  دون أي تقريب.
                </div>
              ) : relationResult.matches.length === 0 ? (
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] p-4 text-xs sm:text-sm text-[#53605E] dark:text-[#B7C1BC]">
                  لا توجد أي كلمة في هذا المستودع يساوي تكرارها{' '}
                  <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {relationResult.expectedCount?.toLocaleString('en-US')}
                  </strong>
                  .
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#235251] rounded-[6px] bg-[#FFFFFF] dark:bg-[#101817]">
                    <table className="w-full min-w-[460px] text-right border-collapse text-xs">
                      <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">#</th>
                          <th className="py-2 px-3 font-semibold">الكلمة المطابقة</th>
                          <th className="py-2 px-3 font-semibold">التكرار</th>
                          <th className="py-2 px-3 font-semibold">الصيغ المندرجة</th>
                          <th className="py-2 px-3 font-semibold">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                        {relationResult.matches
                          .slice(0, relationMatchesLimit)
                          .map((match, idx) => (
                            <tr
                              key={match.key}
                              className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/50"
                            >
                              <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                                {(idx + 1).toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 font-quran text-base font-normal text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                                {match.key}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                                {match.count.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                {match.rawForms.length.toLocaleString('en-US')} صيغة مضبوطة
                              </td>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => handleInspectWord(match.key, 'explorer')}
                                  className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  فتح في المستكشف
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {relationResult.matches.length > relationMatchesLimit && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setRelationMatchesLimit(c => c + 50)}
                        className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        عرض 50 كلمة إضافية ({relationResult.matches.length.toLocaleString('en-US')}{' '}
                        إجمالاً)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* د. إعدادات التطبيع */}
      {subTab === 'normalization' && (
        <section className="space-y-4" aria-label="إعدادات التطبيع">
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/50 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  السياسة الإملائية النشطة لرواية {riwayah === 'hafs' ? 'حفص' : 'ورش'}
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  تُطبَّق هذه القواعد على «المستوى اللفظي الإملائي» فقط، بينما يبقى «المستوى اللفظي الرسومي» ثابتاً لا يتغير.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <NormalizationOptionsControl
                  riwayah={riwayah}
                  graphicRepository={graphicRepo}
                  appliedPolicy={activePolicy}
                  previousPolicy={previousPolicy}
                  onApplyPolicy={handleApplyPolicy}
                  onRevertToPrevious={handleRevertToPreviousPolicy}
                  level={level}
                  onChangeLevel={setLevel}
                  buttonLabel="تعديل خيارات التطبيع ومعاينة التصادمات"
                />
                {previousPolicy && !isSamePolicy(previousPolicy, activePolicy) && (
                  <button
                    type="button"
                    onClick={handleRevertToPreviousPolicy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-[#1A5C5C] dark:text-[#C5A16A] hover:border-[#1A5C5C] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>العودة إلى السياسة السابقة</span>
                  </button>
                )}
                {!isDefaultPolicy && (
                  <button
                    type="button"
                    onClick={handleResetDefaultOrthographic}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>استعادة الوضع الإملائي الافتراضي</span>
                  </button>
                )}
              </div>
            </div>

            {level === 'graphic' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0]/70 dark:bg-[#172322] px-3.5 py-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                <span>
                  أنت تستعرض الآن «المستوى اللفظي الرسومي»؛ لذا لا تظهر آثار التطبيع الإملائي إلا عند الانتقال للمستوى الإملائي.
                </span>
                <button
                  type="button"
                  onClick={() => setLevel('orthographic')}
                  className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  التبديل إلى المستوى الإملائي
                </button>
              </div>
            )}

            {/* جدول السياسة النشطة بصياغة عربية صافية */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {humanPolicyRows.map(row => (
                <div
                  key={row.id}
                  className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {row.axisLabel}
                    </span>
                    <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                      {row.isDefault ? 'الوضع الافتراضي' : 'معدّل'}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    {row.valueLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* أثر السياسة النشطة على المستودع الإملائي */}
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]/40 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                التصادمات والدمجات الفعلية تحت السياسة الإملائية النشطة
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                {orthographicRepo.collisionGroups.length.toLocaleString('en-US')} مجموعة دمج ·{' '}
                {orthographicRepo.uniqueKeysCount.toLocaleString('en-US')} مفتاحاً إملائياً (مقابل{' '}
                {graphicRepo.uniqueKeysCount.toLocaleString('en-US')} رسومياً)
              </span>
            </div>

            {orthographicRepo.collisionGroups.length === 0 ? (
              <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#101817] p-4 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                لا توجد أي تصادمات أو دمجات بين صيغ مختلفة في هذه السياسة؛ كل مفتاح إملائي يطابق صيغة رسومية واحدة مستقلة.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#235251] rounded-[6px] bg-[#FFFFFF] dark:bg-[#101817]">
                  <table className="w-full min-w-[520px] text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">المفتاح بعد الدمج</th>
                        <th className="py-2 px-3 font-semibold">الصيغ الرسومية المدمجة</th>
                        <th className="py-2 px-3 font-semibold">مجموع التكرار</th>
                        <th className="py-2 px-3 font-semibold">السبب</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {orthographicRepo.collisionGroups
                        .slice(0, collisionListLimit)
                        .map(group => (
                          <tr
                            key={group.normalizedKey}
                            className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/50 align-top"
                          >
                            <td className="py-2 px-3 font-quran text-base font-normal text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap">
                              {group.normalizedKey}
                            </td>
                            <td className="py-2 px-3 space-y-1">
                              {group.variants.map(v => (
                                <div key={v.graphicKey} className="flex items-center gap-2">
                                  <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                    {v.graphicKey}
                                  </span>
                                  <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                    ({v.count.toLocaleString('en-US')})
                                  </span>
                                </div>
                              ))}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                              {group.mergedCount.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                              {group.reasons.join(' · ') || 'دمج إملائي'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {orthographicRepo.collisionGroups.length > collisionListLimit && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setCollisionListLimit(c => c + 20)}
                      className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                    >
                      عرض 20 مجموعة إضافية ({orthographicRepo.collisionGroups.length.toLocaleString('en-US')}{' '}
                      إجمالاً)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
