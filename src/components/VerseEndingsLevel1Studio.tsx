import React, { useMemo, useState } from 'react';
import { QuranSurahCorpus } from '../types';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
  LEVEL1_GROUPING_LABELS,
  Level1CorpusAnalysis,
  Level1DiacriticsConfig,
  Level1Granularity,
  Level1GroupingCriterion,
  Level1NormalizationConfig,
  Level1StandardConfig,
  Level1StandardProfile
} from '../types/verseEndingsStandards';
import {
  cloneLevel1Config,
  compareLevel1Standards,
  computeLevel1SimilarityMatrix,
  configsEqual,
  describeActiveLevel1Config,
  getLevel1ConfigHash,
  getTopLevel1SimilarSurahs,
  resolveEffectiveLevel1Rules
} from '../utils/verseEndingsLevel1Engine';
import { formatSurahName } from '../utils/arabic';
import {
  SlidersHorizontal,
  RotateCcw,
  Save,
  Trash2,
  ChevronDown,
  ChevronUp,
  GitCompare,
  Code2,
  Grid,
  CheckCircle2,
  ArrowLeftRight,
  AlertTriangle
} from 'lucide-react';

interface VerseEndingsLevel1StudioProps {
  config: Level1StandardConfig;
  activeProfileId: string;
  customProfiles: Level1StandardProfile[];
  corpusAnalysis: Level1CorpusAnalysis;
  isDark: boolean;
  onChangeConfig: (next: Level1StandardConfig, profileId?: string) => void;
  onSelectProfile: (profile: Level1StandardProfile) => void;
  onSaveProfile: (name: string, description: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onResetDefault: () => void;
  embeddedInModal?: boolean;
}

export const VerseEndingsLevel1Studio: React.FC<VerseEndingsLevel1StudioProps> = ({
  config,
  activeProfileId,
  customProfiles,
  corpusAnalysis,
  isDark,
  onChangeConfig,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
  onResetDefault,
  embeddedInModal = false
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [showSaveForm, setShowSaveForm] = useState<boolean>(false);
  const [showProvenance, setShowProvenance] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newDesc, setNewDesc] = useState<string>('');

  const allProfiles = useMemo(
    () => [...BUILT_IN_LEVEL1_PRESETS, ...customProfiles],
    [customProfiles]
  );

  const isDefault = configsEqual(config, DEFAULT_LEVEL1_CONFIG);
  const activeMeta = LEVEL1_GROUPING_LABELS[config.groupingCriterion];
  const provenance = useMemo(() => describeActiveLevel1Config(config), [config]);
  const activeHash = useMemo(() => getLevel1ConfigHash(config), [config]);
  const effectiveRules = useMemo(() => resolveEffectiveLevel1Rules(config), [config]);

  const setGroupingCriterion = (groupingCriterion: Level1GroupingCriterion) => {
    const next = cloneLevel1Config(config);
    const wasOrthographic =
      config.groupingCriterion === 'last_2_chars' ||
      config.groupingCriterion === 'last_3_chars' ||
      config.groupingCriterion === 'last_4_chars' ||
      config.groupingCriterion === 'full_word_ending';
    const isNowOrthographic =
      groupingCriterion === 'last_2_chars' ||
      groupingCriterion === 'last_3_chars' ||
      groupingCriterion === 'last_4_chars' ||
      groupingCriterion === 'full_word_ending';
    if ((!wasOrthographic && isNowOrthographic) || groupingCriterion === 'full_word_ending') {
      next.normalization.collapseMaddAndLeen = false;
    }
    next.groupingCriterion = groupingCriterion;
    onChangeConfig(next, 'custom_unsaved');
  };

  const toggleDiacritic = (key: keyof Level1DiacriticsConfig) => {
    const next = cloneLevel1Config(config);
    const nextVal = !next.diacritics[key];
    next.diacritics[key] = nextVal;
    // Prevent silent contradictory UI state: enabling preserveShaddah disables flattenShaddah
    if (key === 'preserveShaddah' && nextVal && next.normalization.flattenShaddah) {
      next.normalization.flattenShaddah = false;
    }
    if (key === 'ignoreDiacritics' && nextVal && next.groupingCriterion === 'custom' && next.customParams.includeFinalHarakah) {
      next.customParams.includeFinalHarakah = false;
    }
    onChangeConfig(next, 'custom_unsaved');
  };

  const toggleNormalization = (key: keyof Level1NormalizationConfig) => {
    const next = cloneLevel1Config(config);
    const nextVal = !next.normalization[key];
    next.normalization[key] = nextVal;
    // Prevent silent contradictory UI state: enabling flattenShaddah disables preserveShaddah
    if (key === 'flattenShaddah' && nextVal && next.diacritics.preserveShaddah) {
      next.diacritics.preserveShaddah = false;
    }
    onChangeConfig(next, 'custom_unsaved');
  };

  const setGranularity = (granularity: Level1Granularity) => {
    const next = cloneLevel1Config(config);
    next.granularity = granularity;
    onChangeConfig(next, 'custom_unsaved');
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onSaveProfile(newName.trim(), newDesc.trim());
    setNewName('');
    setNewDesc('');
    setShowSaveForm(false);
  };

  const panelBg = isDark
    ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
    : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]';
  const subCardBg = isDark
    ? 'bg-[#0E1817] border-[#283835]'
    : 'bg-[#F7F4EA] border-[#DED8C9]';

  const diacriticItems: { key: keyof Level1DiacriticsConfig; label: string; hint: string }[] = [
    {
      key: 'ignoreDiacritics',
      label: 'تجاهل الحركات والتشكيل السطحي',
      hint: 'توحيد الكلمات بغض النظر عن التشكيل الكتابي النهائي'
    },
    {
      key: 'preserveShortVowels',
      label: 'اعتبار الحركات القصيرة فروقاً مستقلة',
      hint: 'فصل الفتحة (ـَ) والضمة (ـُ) والكسرة (ـِ)'
    },
    {
      key: 'preserveMadd',
      label: 'اعتبار المدود فروقاً مستقلة',
      hint: 'حفظ التمييز بين مد الألف والواو والياء'
    },
    {
      key: 'preserveSukun',
      label: 'التمييز بين السكون والحركة',
      hint: 'فصل الساكن الصحيح أو المقطع المسكّن عما قبله'
    },
    {
      key: 'preserveShaddah',
      label: 'التمييز بين المشدد وغير المشدد',
      hint: 'إبقاء التشديد (ـّ) علامة فارقة عند التصنيف'
    },
    {
      key: 'preserveTanween',
      label: 'التمييز بين التنوين والحركات العادية',
      hint: 'فصل (ـً / ـٌ / ـٍ) عن الفتحة والضمة والكسرة'
    }
  ];

  const normalizationItems: { key: keyof Level1NormalizationConfig; label: string; hint: string }[] = [
    {
      key: 'unifyTaaMarbutah',
      label: 'التاء المربوطة والهاء (ة ← ه)',
      hint: 'توحيد التاء المربوطة مع الهاء وقفاً مقابل فصلهما'
    },
    {
      key: 'unifyAlifMaqsurah',
      label: 'الألف والألف المقصورة (ى ← ا)',
      hint: 'دمج الألف المقصورة مع الألف الممدودة مقابل إبقائها'
    },
    {
      key: 'normalizeTanweenFathAlif',
      label: 'تنوين الفتح والألف التابعة له (ـًا ← ا)',
      hint: 'اعتبار ألف العوض نهاية مستقرة مقابل إبقاء التنوين'
    },
    {
      key: 'stripAttachedPronouns',
      label: 'تجريد الضمائر المتصلة (-هم / -كم / -ها / -ه / -كَ / -ي)',
      hint: 'إسقاط الضمير الظاهر بقواعد محافظة لتحليل نهاية الكلمة السابقة له (تجريد سطحي للضمير، وليس استخراجاً للجذر الصرفي)'
    },
    {
      key: 'collapseMaddAndLeen',
      label: 'دمج حروف المد واللين السابقة',
      hint: 'توحيد اللين والمد أو تجاهل حامل المد قبل الروي'
    },
    {
      key: 'flattenShaddah',
      label: 'تخفيف الحروف المشددة (Cّ ← C)',
      hint: 'تحويل الحرف المشدد إلى حرف مفرد في البناء'
    }
  ];

  return (
    <div className={`rounded-[8px] border transition-colors ${panelBg}`}>
      {/* Studio Top Calibration Ribbon */}
      <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-start gap-2.5 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap text-xs font-bold">
              <span>إعدادات المستوى الأول المرنة (مختبر المعايير الإحصائية)</span>
              <span className="text-[11px] font-mono font-normal text-[#53605E] dark:text-[#A8BCB9]">
                · {activeMeta.title} · {activeMeta.streamLabel} · {corpusAnalysis.totalCategories} فئة ({corpusAnalysis.totalVerses.toLocaleString('en-US')} آية)
              </span>
            </div>
            <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
              {activeMeta.subtitle} — جميع التعديلات تخص المستوى الأول فقط ولا تغيّر تعريف المستوى الثاني.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <select
            value={
              !allProfiles.some(p => p.id === activeProfileId) &&
              config.groupingCriterion === 'full_word_ending'
                ? 'full_word_ending'
                : activeProfileId
            }
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'full_word_ending') {
                setGroupingCriterion('full_word_ending');
                return;
              }
              const found = allProfiles.find(p => p.id === val);
              if (found) onSelectProfile(found);
            }}
            aria-label="اختر معياراً محفوظاً للمستوى الأول"
            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border outline-none cursor-pointer max-w-[260px] truncate ${
              isDark ? 'bg-[#0E1817] border-[#33433F] text-[#F4F0E7]' : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
            }`}
          >
            {BUILT_IN_LEVEL1_PRESETS.map(p => (
              <option key={p.id} value={p.id}>
                [قياسي] {p.name}
              </option>
            ))}
            <option value="full_word_ending">
              [معيار] {LEVEL1_GROUPING_LABELS.full_word_ending.title}
            </option>
            {customProfiles.map(p => (
              <option key={p.id} value={p.id}>
                [محفوظ] {p.name}
              </option>
            ))}
            {!allProfiles.some(p => p.id === activeProfileId) &&
              config.groupingCriterion !== 'full_word_ending' && (
                <option value="custom_unsaved">تعديل مخصص (غير محفوظ)</option>
              )}
          </select>

          <button
            type="button"
            onClick={() => setShowSaveForm(v => !v)}
            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
              isDark
                ? 'bg-[#163331] border-[#2B7470]/60 text-[#79A9A0] hover:bg-[#1D403D]'
                : 'bg-[#1A5C5C]/10 border-[#1A5C5C]/30 text-[#1A5C5C] hover:bg-[#1A5C5C]/20'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>حفظ المعيار</span>
          </button>

          {customProfiles.some(p => p.id === activeProfileId) && (
            <button
              type="button"
              onClick={() => onDeleteProfile(activeProfileId)}
              title="حذف المعيار المحفوظ"
              className="p-1.5 rounded-[6px] border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onResetDefault}
            disabled={isDefault}
            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 ${
              isDark
                ? 'bg-[#0E1817] border-[#33433F] text-[#A8BCB9] hover:text-white'
                : 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة للافتراضي</span>
          </button>

          <button
            type="button"
            onClick={() => setShowProvenance(v => !v)}
            className={`px-2.5 py-1.5 rounded-[6px] text-xs font-mono border flex items-center gap-1 cursor-pointer ${
              showProvenance
                ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                : isDark
                  ? 'bg-[#0E1817] border-[#33433F] text-[#A8BCB9]'
                  : 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
            }`}
            title="معاينة الإعدادات الدقيقة التي ولّدت النتيجة"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>التوثيق</span>
          </button>

          {!embeddedInModal && (
            <button
              type="button"
              onClick={() => setIsOpen(v => !v)}
              className={`px-2 py-1.5 rounded-[6px] border text-xs flex items-center gap-1 cursor-pointer ${
                isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'
              }`}
              aria-expanded={isOpen}
            >
              {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Inline Save Custom Profile Form */}
      {showSaveForm && (
        <form
          onSubmit={handleSaveSubmit}
          className={`px-4 py-3 border-b flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
            isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F3EFE3] border-[#DED8C9]'
          }`}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="اسم المعيار المخصص (مثلاً: روي + مدود بلا تشديد)..."
            required
            className={`flex-1 px-3 py-1.5 rounded-[6px] text-xs border outline-none ${
              isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
            }`}
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="وصف مختصر (اختياري)..."
            className={`flex-1 px-3 py-1.5 rounded-[6px] text-xs border outline-none ${
              isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
            }`}
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] text-white text-xs font-bold cursor-pointer"
          >
            حفظ وتفعيل
          </button>
          <button
            type="button"
            onClick={() => setShowSaveForm(false)}
            className="px-2.5 py-1.5 rounded-[6px] border border-current/20 text-xs cursor-pointer"
          >
            إلغاء
          </button>
        </form>
      )}

      {/* Active Settings Provenance Inspector */}
      {showProvenance && (
        <div
          className={`px-4 py-3 border-b font-mono text-[11px] space-y-2 ${
            isDark ? 'bg-[#0A1312] border-[#33433F]' : 'bg-[#F4F0E4] border-[#DED8C9]'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              معاينة الإعدادات المُولِّدة للنتيجة · البصمة: {activeHash}
            </span>
            <span className="text-[#53605E] dark:text-[#A8BCB9]">
              الفئات الناتجة: {corpusAnalysis.totalCategories} · المصنّف: {corpusAnalysis.totalClassified}/{corpusAnalysis.totalVerses} · غير مصنف: {corpusAnalysis.totalUnclassified}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#53605E] dark:text-[#B7C1BC]">
            {provenance.summaryLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
          <pre
            dir="ltr"
            className={`p-2 rounded border text-[10px] overflow-x-auto ${
              isDark ? 'bg-[#070D0C] border-[#283835] text-[#9CC2BA]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#1A5C5C]'
            }`}
          >
            {JSON.stringify(config, null, 2)}
          </pre>
        </div>
      )}

      {/* Main 4-Group Calibration Studio */}
      {(embeddedInModal || isOpen) && (
        <div className="p-4 space-y-4">
          {/* 1. Grouping Criterion (8 Options) */}
          <div className={`p-3 rounded-[6px] border ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2.5 flex-wrap gap-2">
              <span className="text-xs font-bold">1. معيار التجميع الأساسي (فصل المسار الصوتي عن الحرفي)</span>
              <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                الوضع النشط: {activeMeta.title} ({activeMeta.streamLabel})
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(LEVEL1_GROUPING_LABELS) as Level1GroupingCriterion[]).map((criterionKey) => {
                const meta = LEVEL1_GROUPING_LABELS[criterionKey];
                const selected = config.groupingCriterion === criterionKey;
                return (
                  <button
                    key={criterionKey}
                    type="button"
                    onClick={() => setGroupingCriterion(criterionKey)}
                    aria-pressed={selected}
                    className={`p-2 rounded-[6px] border text-right transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                        : isDark
                          ? 'bg-[#121C1B] border-[#33433F] text-[#E6E2D8] hover:border-[#79A9A0]'
                          : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]'
                    }`}
                  >
                    <div className="text-xs font-bold leading-snug">{meta.title}</div>
                    <div
                      className={`text-[10px] font-mono mt-0.5 ${
                        selected ? 'text-white/80' : 'text-[#7B8885] dark:text-[#8B9B96]'
                      }`}
                    >
                      {meta.streamLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Criterion Builder when 'custom' is active */}
            {config.groupingCriterion === 'custom' && (
              <div className="mt-3 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] text-[#7B8885] mb-1">الأساس التحليلي</label>
                  <select
                    value={config.customParams.basis}
                    onChange={(e) => {
                      const next = cloneLevel1Config(config);
                      next.customParams.basis = e.target.value as 'phonological' | 'orthographic';
                      onChangeConfig(next, 'custom_unsaved');
                    }}
                    className={`w-full px-2 py-1.5 rounded border text-xs ${
                      isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="phonological">صوتي (عند الوقف)</option>
                    <option value="orthographic">رسمي/حرفي (بالكتابة)</option>
                  </select>
                </div>

                {config.customParams.basis === 'orthographic' ? (
                  <div>
                    <label className="block text-[11px] text-[#7B8885] mb-1">عدد الحروف الخلفية</label>
                    <select
                      value={config.customParams.charCount}
                      onChange={(e) => {
                        const next = cloneLevel1Config(config);
                        next.customParams.charCount = Number(e.target.value) as 1 | 2 | 3 | 4;
                        onChangeConfig(next, 'custom_unsaved');
                      }}
                      className={`w-full px-2 py-1.5 rounded border text-xs ${
                        isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      <option value={1}>آخر حرف واحد</option>
                      <option value={2}>آخر حرفين</option>
                      <option value={3}>آخر 3 أحرف</option>
                      <option value={4}>آخر 4 أحرف</option>
                    </select>
                  </div>
                ) : (
                  <label className="flex items-center gap-2 cursor-pointer self-end py-1.5">
                    <input
                      type="checkbox"
                      checked={config.customParams.includePrevSegment}
                      onChange={() => {
                        const next = cloneLevel1Config(config);
                        next.customParams.includePrevSegment = !next.customParams.includePrevSegment;
                        onChangeConfig(next, 'custom_unsaved');
                      }}
                    />
                    <span>تضمين المقطع السابق للروي</span>
                  </label>
                )}

                <label className="flex items-center gap-2 cursor-pointer self-end py-1.5">
                  <input
                    type="checkbox"
                    checked={config.customParams.includeFinalHarakah}
                    onChange={() => {
                      const next = cloneLevel1Config(config);
                      const nextVal = !next.customParams.includeFinalHarakah;
                      next.customParams.includeFinalHarakah = nextVal;
                      if (nextVal && next.diacritics.ignoreDiacritics) {
                        next.diacritics.ignoreDiacritics = false;
                      }
                      onChangeConfig(next, 'custom_unsaved');
                    }}
                  />
                  <span>ضم العلامة الإعرابية الأخيرة</span>
                </label>
              </div>
            )}
          </div>

          {/* Precedence / Conflict Resolution Banner (only shown if any partial overlap exists) */}
          {effectiveRules.conflicts.length > 0 && (
            <div
              className={`px-3 py-2 rounded-[6px] border text-[11px] font-mono ${
                isDark
                  ? 'bg-[#262118]/70 border-[#B8935F]/50 text-[#E6CFA8]'
                  : 'bg-[#FBF5E6] border-[#B8935F]/60 text-[#6B4E1E]'
              }`}
            >
              <span className="font-bold">قاعدة الأولوية الفعّالة: </span>
              {effectiveRules.conflicts.join(' · ')}
            </div>
          )}

          {/* 2 & 3: Diacritics (6 independent) + Normalization (6 independent) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Diacritics */}
            <div className={`p-3 rounded-[6px] border ${subCardBg}`}>
              <div className="text-xs font-bold mb-2">
                2. التعامل مع التشكيل والحركات (خيارات مستقلة)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {diacriticItems.map(item => {
                  const active = config.diacritics[item.key];
                  return (
                    <label
                      key={item.key}
                      title={item.hint}
                      className={`p-2 rounded-[5px] border flex items-start gap-2 cursor-pointer transition-colors text-xs ${
                        active
                          ? isDark
                            ? 'bg-[#163331] border-[#2B7470] text-[#F4F0E7]'
                            : 'bg-[#1A5C5C]/10 border-[#1A5C5C]/50 text-[#0F1419]'
                          : isDark
                            ? 'bg-[#121C1B] border-[#33433F]/80 text-[#B7C1BC]'
                            : 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleDiacritic(item.key)}
                        className="mt-0.5 accent-[#1A5C5C] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold leading-snug">{item.label}</div>
                        <div className="text-[10px] opacity-75 mt-0.5 leading-snug">{item.hint}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Normalization */}
            <div className={`p-3 rounded-[6px] border ${subCardBg}`}>
              <div className="text-xs font-bold mb-2">
                3. قواعد تطبيع النهايات (تشغيل / إيقاف مستقل)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {normalizationItems.map(item => {
                  const active = config.normalization[item.key];
                  return (
                    <label
                      key={item.key}
                      title={item.hint}
                      className={`p-2 rounded-[5px] border flex items-start gap-2 cursor-pointer transition-colors text-xs ${
                        active
                          ? isDark
                            ? 'bg-[#262118] border-[#B8935F]/70 text-[#F4F0E7]'
                            : 'bg-[#B8935F]/15 border-[#B8935F]/60 text-[#0F1419]'
                          : isDark
                            ? 'bg-[#121C1B] border-[#33433F]/80 text-[#B7C1BC]'
                            : 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleNormalization(item.key)}
                        className="mt-0.5 accent-[#8C6B37] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold leading-snug">{item.label}</div>
                        <div className="text-[10px] opacity-75 mt-0.5 leading-snug">{item.hint}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Granularity (3 Levels) */}
          <div className={`p-3 rounded-[6px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subCardBg}`}>
            <div>
              <div className="text-xs font-bold">4. درجة التفصيل الإحصائي</div>
              <div className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                تتحكم في تجميع المقاطع أم إظهار التفريعات تحت الفئة أم الفصل الكامل دون دمج.
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: 'broad', label: 'تجميع واسع' },
                  { id: 'subdivided', label: 'تجميع مع تقسيمات فرعية' },
                  { id: 'detailed_no_merge', label: 'تصنيف تفصيلي دون دمج' }
                ] as { id: Level1Granularity; label: string }[]
              ).map(g => {
                const selected = config.granularity === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGranularity(g.id)}
                    aria-pressed={selected}
                    className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                        : isDark
                          ? 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC] hover:border-[#79A9A0]'
                          : 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface Level1ComparisonPanelProps {
  corpus: QuranSurahCorpus[];
  currentConfig: Level1StandardConfig;
  customProfiles: Level1StandardProfile[];
  isDark: boolean;
  profileAId?: string;
  profileBId?: string;
  onProfileAChange?: (id: string) => void;
  onProfileBChange?: (id: string) => void;
}

export const Level1ComparisonPanel: React.FC<Level1ComparisonPanelProps> = ({
  corpus,
  currentConfig,
  customProfiles,
  isDark,
  profileAId: controlledProfileAId,
  profileBId: controlledProfileBId,
  onProfileAChange,
  onProfileBChange,
}) => {
  const allProfiles = useMemo(
    () => [
      ...BUILT_IN_LEVEL1_PRESETS,
      ...customProfiles,
      {
        id: '__active_studio__',
        name: 'الإعداد النشط الحالي في المختبر',
        description: 'الإعداد المباشر في لوحة التخصيص',
        isBuiltIn: false,
        createdAt: '',
        updatedAt: '',
        config: currentConfig,
        hash: getLevel1ConfigHash(currentConfig)
      }
    ],
    [customProfiles, currentConfig]
  );

  const [localProfileAId, setLocalProfileAId] = useState<string>('preset_classic_rawiy');
  const [localProfileBId, setLocalProfileBId] = useState<string>('preset_rawiy_prev_segment');
  const profileAId = controlledProfileAId ?? localProfileAId;
  const profileBId = controlledProfileBId ?? localProfileBId;
  const setProfileAId = (id: string) => {
    setLocalProfileAId(id);
    onProfileAChange?.(id);
  };
  const setProfileBId = (id: string) => {
    setLocalProfileBId(id);
    onProfileBChange?.(id);
  };
  const [expandedKeyA, setExpandedKeyA] = useState<string>('ن');

  const configA = useMemo(
    () => allProfiles.find(p => p.id === profileAId)?.config || DEFAULT_LEVEL1_CONFIG,
    [allProfiles, profileAId]
  );
  const configB = useMemo(
    () => allProfiles.find(p => p.id === profileBId)?.config || BUILT_IN_LEVEL1_PRESETS[1].config,
    [allProfiles, profileBId]
  );

  const comparison = useMemo(
    () => compareLevel1Standards(corpus, configA, configB),
    [corpus, configA, configB]
  );

  const getStreamBasis = (cfg: Level1StandardConfig): 'phonological' | 'orthographic' => {
    if (
      cfg.groupingCriterion === 'last_2_chars' ||
      cfg.groupingCriterion === 'last_3_chars' ||
      cfg.groupingCriterion === 'last_4_chars' ||
      cfg.groupingCriterion === 'full_word_ending' ||
      (cfg.groupingCriterion === 'custom' && cfg.customParams.basis === 'orthographic')
    ) {
      return 'orthographic';
    }
    return 'phonological';
  };

  const streamA = getStreamBasis(configA);
  const streamB = getStreamBasis(configB);
  const isCrossStream = streamA !== streamB;

  return (
    <div
      className={`p-4 sm:p-5 rounded-[8px] border space-y-4 ${
        isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <span>المقارنة المباشرة بين معيارين للمستوى الأول (الروي وحده مقابل المقاطع الفرعية)</span>
          </h2>
          <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
            توضح كيفية انقسام كل فئة في المعيار (أ) إلى فئات تفصيلية في المعيار (ب) مع الحفظ العددي الكامل ({comparison.totalVerses.toLocaleString('en-US')} آية).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          <select
            value={profileAId}
            onChange={(e) => setProfileAId(e.target.value)}
            aria-label="المعيار الأول للمقارنة"
            className={`px-2.5 py-1.5 rounded-[6px] border font-semibold ${
              isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'
            }`}
          >
            {allProfiles.map(p => (
              <option key={p.id} value={p.id}>
                أ: {p.name}
              </option>
            ))}
          </select>
          <ArrowLeftRight className="w-4 h-4 text-[#7B8885]" />
          <select
            value={profileBId}
            onChange={(e) => setProfileBId(e.target.value)}
            aria-label="المعيار الثاني للمقارنة"
            className={`px-2.5 py-1.5 rounded-[6px] border font-semibold ${
              isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'
            }`}
          >
            {allProfiles.map(p => (
              <option key={p.id} value={p.id}>
                ب: {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isCrossStream && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-[6px] border text-xs ${
            isDark
              ? 'bg-amber-950/35 border-amber-700/50 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="leading-relaxed">
            <span className="font-bold">تنبيه منهجي — مقارنة بين مسار صوتي ومسار حرفي/رسمي: </span>
            المعيار ({streamA === 'phonological' ? 'أ' : 'ب'}) يقيس <span className="font-semibold">النهاية الصوتية الوقفية</span> بينما المعيار ({streamB === 'orthographic' ? 'ب' : 'أ'}) يقيس <span className="font-semibold">الرسم الحرفي المكتوب</span>. المجموع العددي للآيات محفوظ بالكامل ({comparison.totalVerses.toLocaleString('en-US')} آية دون تكرار)، لكن الوحدات الإحصائية غير متجانسة (مثل: التاء المربوطة، الألف الفارقة، والفواتح المقطعة).
          </div>
        </div>
      )}

      {/* Delta Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-[11px] text-[#7B8885]">فئات المعيار (أ)</div>
          <div className="text-xl font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-1">
            {comparison.configACategoriesCount}
          </div>
        </div>
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-[11px] text-[#7B8885]">فئات المعيار (ب)</div>
          <div className="text-xl font-bold text-[#8C6B37] dark:text-[#C5A16A] mt-1">
            {comparison.configBCategoriesCount}
          </div>
        </div>
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-[11px] text-[#7B8885]">فارق التفريع (ب − أ)</div>
          <div className="text-xl font-bold mt-1">
            {comparison.deltaCategories >= 0 ? `+${comparison.deltaCategories}` : comparison.deltaCategories}
          </div>
        </div>
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-[11px] text-[#7B8885]">التحقق العددي</div>
          <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>{comparison.totalVerses.toLocaleString('en-US')} آية محفوظة</span>
          </div>
        </div>
      </div>

      {/* Split Mapping Table */}
      <div className={`overflow-x-auto border rounded-[6px] ${
        isDark ? 'border-[#33433F]' : 'border-[#DED8C9]'
      }`}>
        <table className="w-full text-right text-xs">
          <thead className={`sticky top-0 border-b text-[11px] font-mono z-10 ${
            isDark ? 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E]'
          }`}>
            <tr>
              <th className="py-2.5 px-3">فئة المعيار (أ)</th>
              <th className="py-2.5 px-3">الآيات</th>
              <th className="py-2.5 px-3">النسبة</th>
              <th className="py-2.5 px-3">عدد التفريعات في (ب)</th>
              <th className="py-2.5 px-3">التوزيع التفصيلي في المعيار (ب)</th>
            </tr>
          </thead>
          <tbody className={`divide-y font-mono ${isDark ? 'divide-[#33433F]/60' : 'divide-[#DED8C9]/60'}`}>
            {comparison.splitBreakdown.map(row => {
              const isExpanded = expandedKeyA === row.categoryA;
              const visibleSplits = isExpanded ? row.splitsInto : row.splitsInto.slice(0, 6);
              return (
                <tr
                  key={row.categoryA}
                  onClick={() => setExpandedKeyA(isExpanded ? '' : row.categoryA)}
                  className={`cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-[#0E201E]' : 'hover:bg-[#F7F4EA]'
                  }`}
                >
                  <td className="py-2.5 px-3 font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                    {row.categoryA}
                  </td>
                  <td className="py-2.5 px-3 tabular-nums font-bold">
                    {row.countA.toLocaleString('en-US')}
                  </td>
                  <td className="py-2.5 px-3 tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                    {row.pctA}%
                  </td>
                  <td className="py-2.5 px-3 tabular-nums">
                    {row.splitsInto.length}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      {visibleSplits.map(sp => (
                        <span key={sp.categoryB} className="whitespace-nowrap">
                          <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{sp.categoryB}</strong>
                          <span className="text-[#7B8885] dark:text-[#8B9B96] mr-1">
                            {sp.count.toLocaleString('en-US')} ({sp.pctOfA}%)
                          </span>
                        </span>
                      ))}
                      {!isExpanded && row.splitsInto.length > 6 && (
                        <span className="text-[#1A5C5C] dark:text-[#79A9A0] underline">
                          +{row.splitsInto.length - 6} المزيد...
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface Level1SimilarityPanelProps {
  corpus: QuranSurahCorpus[];
  selectedSurahNumber: number;
  config: Level1StandardConfig;
  isDark: boolean;
  onSelectSurah: (surahNumber: number) => void;
  limit?: 10 | 20;
  onLimitChange?: (limit: 10 | 20) => void;
}

export const Level1SimilarityPanel: React.FC<Level1SimilarityPanelProps> = ({
  corpus,
  selectedSurahNumber,
  config,
  isDark,
  onSelectSurah,
  limit: controlledLimit,
  onLimitChange,
}) => {
  const [localLimit, setLocalLimit] = useState<10 | 20>(10);
  const limit = controlledLimit ?? localLimit;
  const setLimit = (n: 10 | 20) => {
    setLocalLimit(n);
    onLimitChange?.(n);
  };

  const topSimilar = useMemo(
    () => getTopLevel1SimilarSurahs(corpus, selectedSurahNumber, config, limit),
    [corpus, selectedSurahNumber, config, limit]
  );

  const matrixBundle = useMemo(
    () => computeLevel1SimilarityMatrix(corpus, config),
    [corpus, config]
  );

  const selectedSurah = corpus.find(s => s.number === selectedSurahNumber) || corpus[0];

  // Compact top global pairs across 114 surahs (off-diagonal highest similarity)
  const topGlobalPairs = useMemo(() => {
    const pairs: {
      s1Num: number;
      s1Name: string;
      s2Num: number;
      s2Name: string;
      similarity: number;
      dom1: string;
      dom2: string;
    }[] = [];
    const { matrix, surahNumbers, surahNames, dominantKeys } = matrixBundle;
    for (let i = 0; i < surahNumbers.length; i++) {
      for (let j = i + 1; j < surahNumbers.length; j++) {
        const sim = matrix[i][j];
        if (sim >= 50) {
          pairs.push({
            s1Num: surahNumbers[i],
            s1Name: surahNames[i],
            s2Num: surahNumbers[j],
            s2Name: surahNames[j],
            similarity: sim,
            dom1: dominantKeys[i],
            dom2: dominantKeys[j]
          });
        }
      }
    }
    pairs.sort((a, b) => b.similarity - a.similarity || a.s1Num - b.s1Num);
    return pairs.slice(0, 15);
  }, [matrixBundle]);

  return (
    <div
      className={`p-4 sm:p-5 rounded-[8px] border space-y-4 ${
        isDark ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Grid className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <span>
              مصفوفة تشابه السور وفق المستوى الأول النشط — {selectedSurah ? formatSurahName(selectedSurah.name) : ''}
            </span>
          </h2>
          <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5 font-mono">
            جاكارد الموزون لتوزيع الفئات تحت المعيار النشط ({LEVEL1_GROUPING_LABELS[config.groupingCriterion].title} · البصمة: {matrixBundle.configHash}) — مستقلة تماماً عن المستوى الثاني.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {([10, 20] as const).map(n => (
            <button
              key={n}
              type="button"
              onClick={() => setLimit(n)}
              className={`px-2.5 py-1 rounded border cursor-pointer ${
                limit === n
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                  : isDark
                    ? 'bg-[#0E1817] border-[#33433F]'
                    : 'bg-[#F7F4EA] border-[#DED8C9]'
              }`}
            >
              أقرب {n} سور
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Closest Surahs to Active Surah */}
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-xs font-bold mb-2">
            السور الأقرب إلى {selectedSurah ? formatSurahName(selectedSurah.name) : ''}
          </div>
          <div className="space-y-1.5">
            {topSimilar.map((item, idx) => (
              <div
                key={item.surahNumber}
                onClick={() => onSelectSurah(item.surahNumber)}
                className={`p-2 rounded border flex items-center justify-between gap-2 cursor-pointer transition-colors text-xs ${
                  isDark
                    ? 'bg-[#121C1B] border-[#283835] hover:border-[#79A9A0]'
                    : 'bg-[#FAF8F2] border-[#DED8C9] hover:border-[#1A5C5C]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold">
                    <span className="font-mono text-[#7B8885] ml-1.5">{idx + 1}.</span>
                    {formatSurahName(item.surahName)}
                    <span className="text-[11px] font-mono text-[#7B8885] mr-2">
                      · السائد: {item.dominantKey}
                    </span>
                  </div>
                  {item.sharedCategories.length > 0 && (
                    <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] mt-0.5 truncate">
                      المشترك: {item.sharedCategories.map(sc => `${sc.key} (${sc.pctBase}% / ${sc.pctTarget}%)`).join(' · ')}
                    </div>
                  )}
                </div>
                <span className="font-mono font-bold tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] shrink-0">
                  {item.similarity}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Highest Corpus Pairs under Active Level 1 Standard */}
        <div className={`p-3 rounded-[6px] border ${isDark ? 'bg-[#0E1817] border-[#33433F]' : 'bg-[#F7F4EA] border-[#DED8C9]'}`}>
          <div className="text-xs font-bold mb-2">
            أعلى أزواج السور تشابهاً في المصحف وفق المعيار النشط
          </div>
          <div className="space-y-1.5">
            {topGlobalPairs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#7B8885]">
                لا توجد أزواج تتجاوز 50% تحت درجة التفصيل الحالية؛ جرّب التجميع الأوسع أو تفحّص أقرب السور يميناً.
              </div>
            ) : (
              topGlobalPairs.map((pair) => (
                <div
                  key={`${pair.s1Num}-${pair.s2Num}`}
                  onClick={() => onSelectSurah(pair.s1Num)}
                  className={`p-2 rounded border flex items-center justify-between gap-2 cursor-pointer transition-colors text-xs ${
                    isDark
                      ? 'bg-[#121C1B] border-[#283835] hover:border-[#79A9A0]'
                      : 'bg-[#FAF8F2] border-[#DED8C9] hover:border-[#1A5C5C]'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className="font-bold">{formatSurahName(pair.s1Name)}</span>
                    <span className="mx-1.5 text-[#7B8885]">↔</span>
                    <span className="font-bold">{formatSurahName(pair.s2Name)}</span>
                    <span className="text-[10px] font-mono text-[#7B8885] mr-2">
                      ({pair.dom1} / {pair.dom2})
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                    {pair.similarity}%
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
