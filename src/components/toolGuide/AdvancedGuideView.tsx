/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Advanced Educational Guide View (منصة الدروس التعليمية المتقدمة للأدوات المعقدة)
 * Surah Fingerprint Lab – بصمة السور
 */

import React, { useState, useMemo } from 'react';
import { 
  GraduationCap, 
  Compass, 
  SlidersHorizontal, 
  PlayCircle, 
  BarChart3, 
  BookOpen, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle, 
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Copy, 
  Check, 
  Sparkles, 
  Layers, 
  Eye, 
  ArrowRight,
  Info,
  Maximize2
} from 'lucide-react';
import { 
  AdvancedToolGuideContent, 
  AdvancedGuideSectionId, 
  AdvancedControlItem 
} from '../../types/toolGuides';
import { ADVANCED_SECTIONS_ORDER } from '../../context/ToolGuideContext';
import { getSharedSearchEngine, parseSearchQuery } from '../../search';

interface AdvancedGuideViewProps {
  guide: AdvancedToolGuideContent;
  activeSection: AdvancedGuideSectionId;
  onSelectSection: (section: AdvancedGuideSectionId) => void;
  onNextSection: () => void;
  onPrevSection: () => void;
}

const SECTION_CONFIG: Record<AdvancedGuideSectionId, { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }> = {
  'conceptual-intro': { label: '1. مقدمة مفاهيمية', shortLabel: 'المفهوم', icon: GraduationCap },
  'research-spectrum': { label: '2. السؤال البحثي', shortLabel: 'الأسئلة', icon: Compass },
  'interface-anatomy': { label: '3. تشريح الواجهة', shortLabel: 'الواجهة', icon: SlidersHorizontal },
  'guided-tours': { label: '4. جولات تطبيقية', shortLabel: 'الجولات', icon: PlayCircle },
  'visual-reading': { label: '5. القراءة البصرية', shortLabel: 'الرسوم', icon: BarChart3 },
  'glossary': { label: '6. قاموس المصطلحات', shortLabel: 'القاموس', icon: BookOpen },
  'faq-troubleshooting': { label: '7. أسئلة وأخطاء شائعة', shortLabel: 'الأخطاء', icon: AlertTriangle }
};

export const AdvancedGuideView: React.FC<AdvancedGuideViewProps> = ({
  guide,
  activeSection,
  onSelectSection,
  onNextSection,
  onPrevSection
}) => {
  const currentIndex = ADVANCED_SECTIONS_ORDER.indexOf(activeSection);
  const progressPercent = Math.round(((currentIndex + 1) / ADVANCED_SECTIONS_ORDER.length) * 100);

  // Local state for interactive features
  const [selectedTourIndex, setSelectedTourIndex] = useState(0);
  const [copiedTourId, setCopiedTourId] = useState<string | null>(null);
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [expandedGlossaryTerm, setExpandedGlossaryTerm] = useState<string | null>(null);
  const [controlTypeFilter, setControlTypeFilter] = useState<string>('all');
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(0);

  const activeTour = guide.guidedTours.tours[selectedTourIndex] || guide.guidedTours.tours[0];

  const handleCopyTour = (tour: typeof activeTour) => {
    const text = `جولة تطبيقية: ${tour.title}\nالهدف: ${tour.objective}\nالخطوات:\n` +
      tour.actionSteps.map((s, idx) => `${idx + 1}. ${s}`).join('\n') +
      `\nالمخرجات المتوقعة: ${tour.visualOutcome}\nطريقة القراءة: ${tour.readingGuide}`;
    navigator.clipboard.writeText(text);
    setCopiedTourId(tour.id);
    setTimeout(() => setCopiedTourId(null), 2500);
  };

  const glossaryParsed = useMemo(() => parseSearchQuery(glossaryQuery), [glossaryQuery]);

  const filteredGlossary = useMemo(() => {
    if (!glossaryQuery.trim()) return guide.glossary.terms;
    if (glossaryParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    const ortho = { mode: 'orthographic' as const, dotlessSearch: false };
    const prosePunctRe = /[\u2010-\u2015()[\]{}«»"':;،؛,.!?؟/]+/g;
    const matchField = (field: string) =>
      engine.isTextMatch(field, glossaryQuery, ortho) ||
      engine.isTextMatch(field.replace(prosePunctRe, ' '), glossaryQuery, ortho);
    return guide.glossary.terms.filter(t =>
      matchField(t.termArabic) ||
      (t.termEnglish && glossaryParsed.terms.some(term => t.termEnglish!.toLowerCase().includes(term.toLowerCase()))) ||
      matchField(t.simpleDefinition)
    );
  }, [guide.glossary.terms, glossaryQuery, glossaryParsed]);

  const filteredControls = useMemo(() => {
    if (controlTypeFilter === 'all') return guide.interfaceAnatomy.controls;
    return guide.interfaceAnatomy.controls.filter(c => c.type === controlTypeFilter);
  }, [guide.interfaceAnatomy.controls, controlTypeFilter]);

  return (
    <div className="flex flex-col h-full bg-[#FAF7F0] dark:bg-[#0D1413] text-[#0F1419] dark:text-[#F4F0E7]">
      
      {/* 1. Ultra-Compact Single-Line Lesson Bar (~38px) */}
      <div className="border-b border-[#DED8C9] dark:border-[#263532] bg-[#F4F0E4]/90 dark:bg-[#121C1A]/90 px-3 sm:px-5 py-1.5 shrink-0 flex items-center justify-between gap-2 select-none">
        {/* 7 Lesson Tabs in Single Horizontal Row */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
          {ADVANCED_SECTIONS_ORDER.map((secId, idx) => {
            const secCfg = SECTION_CONFIG[secId];
            const Icon = secCfg.icon;
            const isActive = activeSection === secId;
            const isCompleted = idx < currentIndex;

            return (
              <button
                key={secId}
                onClick={() => onSelectSection(secId)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-xs font-bold font-sans-arabic whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                    : isCompleted
                    ? 'bg-[#EAE4D3] dark:bg-[#1A2624] text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#E2DCC9]'
                    : 'bg-[#F1ECE0] dark:bg-[#16211F] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#EAE4D3] dark:hover:bg-[#1E2C2A]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#C5A16A]' : 'opacity-70'}`} />
                <span className="hidden md:inline">{secCfg.label}</span>
                <span className="md:hidden">{secCfg.shortLabel}</span>
                {isCompleted && !isActive && (
                  <CheckCircle2 className="w-2.5 h-2.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Compact Stepper & Progress Pill */}
        <div className="hidden sm:flex items-center gap-2 shrink-0 text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] border-r border-[#DED8C9] dark:border-[#263532] pr-2.5 mr-1">
          <span>{currentIndex + 1}/7 ({progressPercent}%)</span>
          <div className="w-12 h-1.5 bg-[#DED8C9] dark:bg-[#263532] rounded-full overflow-hidden">
            <div 
              className="h-full bg-[#1A5C5C] dark:bg-[#79A9A0] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Main Lesson Content Area - Maximum Scrollable Height */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 md:px-8 py-4 space-y-4">

        {/* ======================================================== */}
        {/* الوحدة 1: مقدمة مفاهيمية */}
        {/* ======================================================== */}
        {activeSection === 'conceptual-intro' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            {/* Meta Tags in Content View */}
            <div className="flex items-center gap-2 flex-wrap pb-1">
              <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/15 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[11px] font-bold font-mono">
                {guide.masterclassBadge}
              </span>
              <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
                ⏱️ {guide.estimatedReadTimeMinutes} دقائق تعلم وتطبيق
              </span>
            </div>

            {/* Intuitive Mental Model Card */}
            <div className="p-4 sm:p-5 rounded-[8px] bg-gradient-to-br from-[#F7F2E8] to-[#EFE8D6] dark:from-[#162321] dark:to-[#111B19] border border-[#B8935F]/40 shadow-xs relative">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-[6px] bg-[#B8935F]/15 dark:bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] flex items-center justify-center shrink-0 border border-[#B8935F]/30">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] uppercase tracking-wider">
                      التشبيه البديهي والمفهوم من الصفر
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                    {guide.conceptualIntro.intuitiveAnalogy}
                  </h3>
                  <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    {guide.conceptualIntro.coreConcept}
                  </p>
                </div>
              </div>
            </div>

            {/* 3 Core Analytical Pillars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                <span className="text-xs font-bold font-mono text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1.5">
                  <Eye className="w-4 h-4" />
                  الظاهرة المستكشفة
                </span>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  {guide.conceptualIntro.phenomenonExplored}
                </p>
              </div>

              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                <span className="text-xs font-bold font-mono text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <Info className="w-4 h-4" />
                  لماذا نحتاج هذا التحليل؟
                </span>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  {guide.conceptualIntro.whyNeeded}
                </p>
              </div>

              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                <span className="text-xs font-bold font-mono text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1.5">
                  <Layers className="w-4 h-4" />
                  الفرق عن الأدوات القريبة
                </span>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  {guide.conceptualIntro.distinctionFromPeers}
                </p>
              </div>
            </div>

            {/* Learning Outcomes Checklist */}
            <div className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-3">
              <h4 className="text-xs font-bold font-mono uppercase tracking-wider text-[#1A5C5C] dark:text-[#79A9A0]">
                ماذا ستتعلم وتتقن بنهاية هذا الدليل المتقدم؟
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {guide.learningOutcomes.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-[#2C3835] dark:text-[#D8E1DD]">
                    <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {guide.conceptualIntro.historicalOrScholarlyContext && (
              <div className="p-3.5 rounded-[6px] border border-[#B8935F]/30 bg-[#F7F2E8]/60 dark:bg-[#1B2724]/40 text-xs text-[#8C6B37] dark:text-[#C5A16A] leading-relaxed">
                <strong>سياق علمي وبلاغي: </strong>
                {guide.conceptualIntro.historicalOrScholarlyContext}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 2: السؤال البحثي وإمكانات الأداة */}
        {/* ======================================================== */}
        {activeSection === 'research-spectrum' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* Primary Question Banner */}
            <div className="p-5 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#1A5C5C]/30 space-y-2">
              <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] uppercase">
                السؤال البحثي المحوري للأداة
              </span>
              <h3 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                {guide.researchSpectrum.primaryQuestion}
              </h3>
            </div>

            {/* Sub-Questions Cards */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                أسئلة فرعية وكيف ترتبط بإمكانات الأداة
              </h4>
              <div className="space-y-3">
                {guide.researchSpectrum.subQuestions.map((sq, idx) => (
                  <div key={idx} className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <h5 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                        {sq.question}
                      </h5>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      <div className="p-2.5 rounded-[6px] bg-[#F4F0E4] dark:bg-[#1B2724] border border-[#DED8C9]/60 dark:border-[#263532] space-y-1">
                        <span className="text-[10px] font-mono text-[#1A5C5C] dark:text-[#79A9A0] font-bold">إمكانية الأداة المسؤولة:</span>
                        <p className="text-[#53605E] dark:text-[#B7C1BC]">{sq.capabilityLink}</p>
                      </div>

                      <div className="p-2.5 rounded-[6px] bg-[#F4F0E4] dark:bg-[#1B2724] border border-[#DED8C9]/60 dark:border-[#263532] space-y-1">
                        <span className="text-[10px] font-mono text-[#8C6B37] dark:text-[#C5A16A] font-bold">ما ستكتشفه:</span>
                        <p className="text-[#53605E] dark:text-[#B7C1BC]">{sq.expectedDiscovery}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Scope Boundaries: Can Answer vs Cannot Answer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#1A5C5C]/30 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>ما تجيب عنه الأداة بامتياز:</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#2C3835] dark:text-[#D8E1DD]">
                  {guide.researchSpectrum.scopeBoundaries.canDiscover.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">✓</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#B8935F]/30 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                  <AlertTriangle className="w-4 h-4" />
                  <span>حدود الأداة وما لا تجيب عنه:</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  {guide.researchSpectrum.scopeBoundaries.cannotAnswer.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">✕</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 3: تشريح واجهة الأداة بالتفصيل */}
        {/* ======================================================== */}
        {activeSection === 'interface-anatomy' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              {guide.interfaceAnatomy.overviewText}
            </div>

            {/* Filter by Control Type */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono">
              <span className="text-[#7B8885] dark:text-[#8B9B96] shrink-0">تصفية العناصر:</span>
              {[
                { id: 'all', label: 'الكل' },
                { id: 'selector', label: 'القوائم' },
                { id: 'toggle', label: 'المفاتيح' },
                { id: 'slider', label: 'المزلاجات' },
                { id: 'button', label: 'الأزرار' },
                { id: 'zoom-pan', label: 'التكبير' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setControlTypeFilter(f.id)}
                  className={`px-2.5 py-1 rounded-[4px] border transition-colors cursor-pointer ${
                    controlTypeFilter === f.id
                      ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C]'
                      : 'bg-[#F1ECE0] dark:bg-[#16211F] border-[#DED8C9] dark:border-[#263532] text-[#53605E] dark:text-[#B7C1BC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Controls Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredControls.map((ctrl) => (
                <div 
                  key={ctrl.id}
                  className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-3 transition-all hover:border-[#1A5C5C]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="p-1 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 text-xs">
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </span>
                      <h4 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                        {ctrl.label}
                      </h4>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#1F2C29] text-[#7B8885] dark:text-[#8B9B96] border border-[#DED8C9] dark:border-[#33433F]">
                      {ctrl.type}
                    </span>
                  </div>

                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    {ctrl.exactFunction}
                  </p>

                  <div className="space-y-1.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#263532] text-[11px]">
                    <div className="flex items-start gap-1.5 text-[#2C3835] dark:text-[#D8E1DD]">
                      <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">الموقع:</span>
                      <span>{ctrl.locationInUI}</span>
                    </div>

                    <div className="flex items-start gap-1.5 text-[#2C3835] dark:text-[#D8E1DD]">
                      <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">متى تستخدمه:</span>
                      <span>{ctrl.whenToUse}</span>
                    </div>

                    {ctrl.recommendedSetting && (
                      <div className="flex items-start gap-1.5 text-[#1A5C5C] dark:text-[#79A9A0] font-medium bg-[#1A5C5C]/5 dark:bg-[#1A5C5C]/15 p-1.5 rounded-[4px]">
                        <span className="font-bold">الموصى به:</span>
                        <span>{ctrl.recommendedSetting}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* View Modes if available */}
            {guide.interfaceAnatomy.viewModes && guide.interfaceAnatomy.viewModes.length > 0 && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                  طرق العرض المتاحة داخل الأداة
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {guide.interfaceAnatomy.viewModes.map((vm) => (
                    <div key={vm.id} className="p-3.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-1.5">
                      <h5 className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{vm.name}</h5>
                      <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">{vm.description}</p>
                      <div className="text-[11px] text-[#8C6B37] dark:text-[#C5A16A] pt-1">
                        <strong>الأفضل لـ:</strong> {vm.bestFor}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 4: جولات وتطبيقات عملية */}
        {/* ======================================================== */}
        {activeSection === 'guided-tours' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                {guide.guidedTours.introText}
              </p>

              {/* Tour Level Tabs */}
              <div className="flex items-center gap-1.5">
                {guide.guidedTours.tours.map((t, idx) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTourIndex(idx)}
                    className={`px-3 py-1.5 rounded-[6px] text-xs font-bold font-sans-arabic transition-all cursor-pointer ${
                      selectedTourIndex === idx
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                        : 'bg-[#F1ECE0] dark:bg-[#16211F] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#EAE4D3]'
                    }`}
                  >
                    {t.levelLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Tour Scenario Card */}
            <div className="p-5 sm:p-6 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#1A5C5C]/30 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#263532] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      {activeTour.badgeText}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                    {activeTour.title}
                  </h3>
                </div>

                <button
                  onClick={() => handleCopyTour(activeTour)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#263532] bg-[#F4F0E4] dark:bg-[#1B2724] text-xs font-mono text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                >
                  {copiedTourId === activeTour.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>تم النسخ!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ خطوات الجولة</span>
                    </>
                  )}
                </button>
              </div>

              {/* Target Settings Box */}
              <div className="p-3.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                  الإعدادات التي ينبغي تحديدها في الواجهة:
                </span>
                <div className="flex flex-wrap gap-2">
                  {activeTour.targetSettings.map((ts, idx) => (
                    <div key={idx} className="px-2.5 py-1 rounded-[4px] bg-[#FAF7F0] dark:bg-[#1A2624] border border-[#DED8C9] dark:border-[#33433F] text-xs font-mono">
                      <span className="text-[#7B8885] dark:text-[#8B9B96]">{ts.control}: </span>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{ts.setting}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Steps */}
              <div className="space-y-2.5 pt-1">
                <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                  خطوات تنفيذ الاستعلام خطوة بخطوة:
                </h4>
                <ol className="space-y-2">
                  {activeTour.actionSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-[#2C3835] dark:text-[#D8E1DD]">
                      <span className="w-5 h-5 rounded-full bg-[#1A5C5C] text-[#F4F0E7] font-mono text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* What will appear + Reading guide */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#DED8C9] dark:border-[#263532]">
                <div className="p-3.5 rounded-[6px] bg-[#F4F0E4] dark:bg-[#1B2724] border border-[#DED8C9]/80 dark:border-[#263532] space-y-1.5">
                  <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1.5">
                    <Eye className="w-4 h-4" />
                    ما الذي سيظهر على الشاشة؟
                  </span>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    {activeTour.visualOutcome}
                  </p>
                </div>

                <div className="p-3.5 rounded-[6px] bg-[#F4F0E4] dark:bg-[#1B2724] border border-[#DED8C9]/80 dark:border-[#263532] space-y-1.5">
                  <span className="text-xs font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" />
                    كيف تقرأ وتفهم هذه المخرجات؟
                  </span>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    {activeTour.readingGuide}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-[6px] bg-[#1A5C5C]/5 dark:bg-[#1A5C5C]/15 border border-[#1A5C5C]/20 text-xs text-[#1A5C5C] dark:text-[#79A9A0] font-medium">
                <strong>الخلاصة البحثية: </strong>
                {activeTour.keyTakeaway}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 5: القراءة البصرية للنتائج */}
        {/* ======================================================== */}
        {activeSection === 'visual-reading' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              {guide.visualReading.introText}
            </p>

            {/* Axes Breakdown */}
            {guide.visualReading.axes && (
              <div className="space-y-3">
                <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                  تفكيك المحاور الرياضية (Axes Breakdown)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {guide.visualReading.axes.map((ax, idx) => (
                    <div key={idx} className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                      <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {ax.axisName}
                      </span>
                      <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                        {ax.dataRepresented}
                      </p>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A] pt-1 border-t border-[#DED8C9]/60 dark:border-[#263532]">
                        <span>اتجاه القراءة: {ax.readingDirection}</span>
                        <span>المقياس: {ax.scaleType}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Color Palette Simulator */}
            {guide.visualReading.colorPalette && (
              <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    {guide.visualReading.colorPalette.paletteName}
                  </h4>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono">
                    {guide.visualReading.colorPalette.concept}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  {guide.visualReading.colorPalette.colorStops.map((stop, idx) => (
                    <div key={idx} className="p-2.5 rounded-[6px] bg-[#FAF7F0] dark:bg-[#111B19] border border-[#DED8C9] dark:border-[#263532] space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span 
                          className="w-4 h-4 rounded-[3px] border border-black/10 shrink-0" 
                          style={{ backgroundColor: stop.colorHex }}
                        />
                        <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">{stop.label}</span>
                      </div>
                      <div className="text-[10px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">{stop.rangeValue}</div>
                      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-tight">{stop.meaning}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Chart Elements */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                عناصر ومكونات الرسم البياني
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {guide.visualReading.chartElements.map((elem, idx) => (
                  <div key={idx} className="p-3.5 rounded-[6px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-1.5">
                    <h5 className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{elem.elementName}</h5>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">{elem.meaning}</p>
                    <div className="text-[11px] text-[#2C3835] dark:text-[#D8E1DD] pt-1">
                      <strong>كيف تفسرها:</strong> {elem.howToInterpret}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pattern Recognition */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase">
                دليل تمييز الأنماط والاتجاهات (Pattern Recognition)
              </h4>
              <div className="space-y-2.5">
                {guide.visualReading.patterns.map((pat, idx) => (
                  <div key={idx} className="p-3.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#16211F] border border-[#DED8C9] dark:border-[#263532] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">{pat.patternName}</span>
                      <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">{pat.exampleContext}</span>
                    </div>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">{pat.visualDescription}</p>
                    <div className="text-xs text-[#1A5C5C] dark:text-[#79A9A0] font-medium pt-0.5">
                      <strong>الدلالة الإحصائية:</strong> {pat.analyticalSignificance}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 6: قاموس المصطلحات والمفاهيم */}
        {/* ======================================================== */}
        {activeSection === 'glossary' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* Search Bar */}
            <div className="space-y-1">
              <div className="relative">
                <Search className="w-4 h-4 text-[#7B8885] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder="ابحث في قاموس مصطلحات هذه الأداة..."
                  className="w-full pr-10 pl-4 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#263532] bg-[#FBF9F2] dark:bg-[#141E1C] text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] focus:outline-none focus:border-[#1A5C5C]"
                />
              </div>
              {glossaryQuery.trim() && glossaryParsed.kind === 'invalid' && (
                <p className="text-xs font-sans-arabic text-amber-700 dark:text-amber-300">
                  {glossaryParsed.error}
                </p>
              )}
            </div>

            {/* Glossary Term Cards */}
            <div className="space-y-3">
              {filteredGlossary.map((term, idx) => {
                const isExpanded = expandedGlossaryTerm === term.termArabic;
                return (
                  <div 
                    key={idx}
                    className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] transition-colors"
                  >
                    <div 
                      onClick={() => setExpandedGlossaryTerm(isExpanded ? null : term.termArabic)}
                      className="flex items-start justify-between gap-3 cursor-pointer select-none"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                            {term.termArabic}
                          </h4>
                          {term.termEnglish && (
                            <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                              ({term.termEnglish})
                            </span>
                          )}
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0]">
                            {term.category}
                          </span>
                        </div>
                        <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                          {term.simpleDefinition}
                        </p>
                      </div>

                      <button className="text-xs font-mono text-[#8C6B37] dark:text-[#C5A16A] shrink-0 pt-1">
                        {isExpanded ? 'طي التفاصيل ▲' : 'شرح مفصل ▼'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-[#DED8C9]/60 dark:border-[#263532] space-y-2 text-xs leading-relaxed text-[#2C3835] dark:text-[#D8E1DD]">
                        <p>{term.deepExplanation}</p>
                        {term.realWorldQuranicExample && (
                          <div className="p-2.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#1B2724] border border-[#B8935F]/30 text-[#8C6B37] dark:text-[#C5A16A]">
                            <strong>مثال قرآني تطبيقي: </strong>
                            {term.realWorldQuranicExample}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* الوحدة 7: أسئلة شائعة وأخطاء الاستخدام */}
        {/* ======================================================== */}
        {activeSection === 'faq-troubleshooting' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* Common Pitfalls Section */}
            <div className="space-y-3">
              <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A]" />
                أخطاء شائعة في الاستخدام وقراءة الواجهة وكيف تتجنبها
              </h4>

              <div className="space-y-3">
                {guide.faqAndTroubleshooting.pitfalls.map((pitfall, idx) => (
                  <div key={idx} className="p-4 rounded-[8px] bg-[#FBF9F2] dark:bg-[#141E1C] border border-[#DED8C9] dark:border-[#263532] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#DC2626] dark:text-[#EF4444] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {pitfall.mistake}
                      </span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] border ${
                        pitfall.type === 'interface_error'
                          ? 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/30'
                          : 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/30'
                      }`}>
                        {pitfall.type === 'interface_error' ? 'سوء استخدام واجهة' : 'سوء استنتاج إحصائي'}
                      </span>
                    </div>

                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      <strong>لماذا يحدث هذا الخطأ؟ </strong>
                      {pitfall.whyItHappens}
                    </p>

                    <div className="p-2.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#1B2724] border border-[#DED8C9]/80 dark:border-[#263532] text-xs text-[#1A5C5C] dark:text-[#79A9A0]">
                      <strong>كيف تتجنبه: </strong>
                      {pitfall.howToAvoid || pitfall.howAvoid}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Beginner FAQs Accordion */}
            <div className="space-y-3 pt-3 border-t border-[#DED8C9] dark:border-[#263532]">
              <h4 className="text-xs font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] uppercase flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                أسئلة شائعة من المستخدمين والباحثين
              </h4>

              <div className="space-y-2.5">
                {guide.faqAndTroubleshooting.faqs.map((faq, idx) => {
                  const isOpen = expandedFaqIndex === idx;
                  return (
                    <div 
                      key={idx}
                      className="rounded-[6px] border border-[#DED8C9] dark:border-[#263532] bg-[#FBF9F2] dark:bg-[#141E1C] overflow-hidden"
                    >
                      <button
                        onClick={() => setExpandedFaqIndex(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between p-3.5 text-right font-sans-arabic text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#1B2724] transition-colors cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <span className="text-[#7B8885] font-mono text-xs">{isOpen ? '▲' : '▼'}</span>
                      </button>

                      {isOpen && (
                        <div className="p-3.5 pt-1 text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed border-t border-[#DED8C9]/40 dark:border-[#263532]">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      </div>

      {/* 3. Bottom Navigation Footer: Previous & Next Module - Compact (~36px) */}
      <div className="border-t border-[#DED8C9] dark:border-[#263532] bg-[#F4F0E4]/90 dark:bg-[#121C1A]/90 px-3 sm:px-6 py-1.5 shrink-0 flex items-center justify-between gap-2 select-none">
        <button
          onClick={onPrevSection}
          disabled={currentIndex === 0}
          className="flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#263532] bg-[#FAF7F0] dark:bg-[#1A2624] text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          <span>الوحدة السابقة</span>
        </button>

        <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] hidden sm:inline">
          {SECTION_CONFIG[activeSection].label}
        </span>

        <button
          onClick={onNextSection}
          disabled={currentIndex === ADVANCED_SECTIONS_ORDER.length - 1}
          className="flex items-center gap-1 px-3 py-1 rounded-[5px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] text-xs font-bold font-sans-arabic disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-xs"
        >
          <span>الوحدة التالية</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

    </div>
  );
};
