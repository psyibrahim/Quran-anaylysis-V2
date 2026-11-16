import React, { useState, useMemo } from 'react';
import { 
  HelpCircle, 
  X, 
  Compass, 
  Target, 
  Cpu, 
  CheckCircle2, 
  Sparkles,
  ArrowLeft,
  Copy,
  Check,
  Search,
  BookOpen,
  AlertTriangle,
  Layers,
  Filter
} from 'lucide-react';
import { useQueryDrawer } from '../context/QueryDrawerContext';
import { useTheme } from '../context/ThemeContext';
import { GUIDE_CATEGORIES, SECTION_GUIDES } from '../data/sectionGuides';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { Drawer } from './overlay/Drawer';

export const QueryDrawer: React.FC = () => {
  const { 
    isOpen, 
    activeGuide, 
    activeGuideId, 
    closeQuery, 
    selectGuide, 
    allGuides,
    selectedCategory,
    setSelectedCategory
  } = useQueryDrawer();
  const { theme } = useTheme();
  const [copied, setCopied] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const debouncedSearch = useDebouncedValue(localSearch, 250);
  const activeSearch = localSearch ? debouncedSearch : '';

  const localSearchParsed = useMemo(() => parseSearchQuery(localSearch), [localSearch]);

  // Filtered guides based on local search and selected category
  const filteredGuides = useMemo(() => {
    const activeParsed = activeSearch.trim() ? parseSearchQuery(activeSearch) : null;
    if (activeParsed && activeParsed.kind === 'invalid') return [];
    return allGuides.filter(g => {
      const matchesCategory = selectedCategory === 'الكل' || g.category === selectedCategory;
      if (!matchesCategory) return false;

      if (!activeSearch.trim()) return true;
      const engine = getSharedSearchEngine();
      const ortho = { mode: 'orthographic' as const };
      return (
        engine.isTextMatch(g.title, activeSearch, ortho) ||
        engine.isTextMatch(g.badge, activeSearch, ortho) ||
        engine.isTextMatch(g.subtitle, activeSearch, ortho) ||
        engine.isTextMatch(g.category, activeSearch, ortho) ||
        engine.isTextMatch(g.whatIsIt, activeSearch, ortho) ||
        engine.isTextMatch(g.whyDoINeedIt, activeSearch, ortho) ||
        engine.isTextMatch(g.howAreResultsCalculated, activeSearch, ortho) ||
        (g.limitationsAndCaveats && engine.isTextMatch(g.limitationsAndCaveats, activeSearch, ortho))
      );
    });
  }, [allGuides, activeSearch, selectedCategory]);

  // Resolve related guides explicitly or from same category (called unconditionally before early return)
  const relatedGuides = useMemo(() => {
    if (!activeGuide) return [];
    if (activeGuide.relatedGuideIds && activeGuide.relatedGuideIds.length > 0) {
      return activeGuide.relatedGuideIds
        .map(id => SECTION_GUIDES[id])
        .filter(Boolean);
    }
    return allGuides
      .filter(g => g.id !== activeGuide.id && g.category === activeGuide.category)
      .slice(0, 4);
  }, [activeGuide, allGuides]);

  if (!activeGuide) return null;

  const handleCopySummary = () => {
    const summary = `${activeGuide.title}\n[التصنيف: ${activeGuide.category} — ${activeGuide.badge}]\n(${activeGuide.subtitle})\n\n1. ما هو هذا المفهوم بالضبط؟\n${activeGuide.whatIsIt}\n\n2. في ماذا أحتاجه ولماذا يستخدمه المشروع؟\n${activeGuide.whyDoINeedIt}\n\n3. كيف حُسبت النتائج والأرقام (المنهجية والمعادلات)؟\n${activeGuide.howAreResultsCalculated}${
      activeGuide.limitationsAndCaveats ? `\n\n4. القيود المنهجية والمحاذير التفسيرية (ما تقيسه الأداة وما لا تثبته):\n${activeGuide.limitationsAndCaveats}` : ''
    }${
      activeGuide.keyInsights?.length ? `\n\n5. إرشادات وتطبيقات عملية:\n${activeGuide.keyInsights.map((ins) => `• ${ins}`).join('\n')}` : ''
    }${activeGuide.exampleNote ? `\n\n6. مثال تطبيقي توضيحي:\n${activeGuide.exampleNote}` : ''}\n\n— مختبر بصمة السور (Surah Fingerprint Lab) —`;
    
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={closeQuery}
      side="left"
      widthClassName="w-full sm:w-[560px] md:w-[650px] max-w-full"
      ariaLabelledBy="query-drawer-title"
      className="border-r"
    >
      {/* Unified Header */}
      <header className="p-4 sm:p-5 bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] border-b border-[#DED8C9] dark:border-[#33433F] shrink-0 flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-mono font-medium border border-[#B8935F]/40 bg-[#C5A16A]/15 text-[#8C6B37] dark:text-[#C5A16A]">
              <Layers className="w-3 h-3 text-[#B8935F]" />
              <span>{activeGuide.category}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-mono border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#1A5C5C] dark:text-[#79A9A0]">
              <HelpCircle className="w-3 h-3 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>{activeGuide.badge}</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#C5A16A]">
              قاعدة معرفة موثقة
            </span>
          </div>
          <h3 
            id="query-drawer-title"
            className="text-lg font-bold font-sans-arabic leading-snug text-[#0F1419] dark:text-[#F4F0E7]"
          >
            {activeGuide.title}
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            {activeGuide.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopySummary}
            className="p-1.5 sm:px-2.5 sm:py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#23302D] text-xs font-mono text-[#0F1419] dark:text-[#F4F0E7] transition-colors flex items-center gap-1.5 cursor-pointer"
            title="نسخ المرجع المعرفي كاملاً إلى الحافظة"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#C5A16A]" />
                <span className="hidden sm:inline text-[#8C6B37] dark:text-[#C5A16A]">تم النسخ</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#53605E] dark:text-[#B7C1BC]" />
                <span className="hidden sm:inline">نسخ الدليل</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={closeQuery}
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
            title="إغلاق لوحة المنهجية (Esc)"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Search & Category Filter Toolbar */}
      <div className="p-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] flex flex-col gap-2 shrink-0">
        <div className="space-y-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8885]" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="ابحث في المفاهيم، المعادلات، التطبيع، الحروف، المصاحف، زيف، سبيرمان..."
              className="w-full pr-8.5 pl-8 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] transition-colors"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] text-xs"
              >
                ✕
              </button>
            )}
          </div>
          {localSearch.trim() && localSearchParsed.kind === 'invalid' && (
            <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
              {localSearchParsed.error}
            </p>
          )}
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-mono scrollbar-thin">
          <span className="shrink-0 text-[#7B8885] dark:text-[#8B9B96] flex items-center gap-1">
            <Filter className="w-3 h-3 text-[#B8935F]" />
            <span>التصنيف:</span>
          </span>
          {GUIDE_CATEGORIES.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2 py-0.5 rounded-[4px] whitespace-nowrap transition-colors cursor-pointer border ${
                selectedCategory === cat
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Live Filter Results Dropdown / Picker when search is active */}
        {activeSearch && (
          <div className="max-h-36 overflow-y-auto rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] divide-y divide-[#DED8C9] dark:divide-[#33433F] text-xs">
            {filteredGuides.length > 0 ? (
              filteredGuides.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    selectGuide(g.id);
                    setLocalSearch('');
                  }}
                  className={`w-full text-right p-2 flex items-center justify-between hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B] cursor-pointer ${
                    g.id === activeGuide.id ? 'bg-[#1A5C5C]/10 font-bold' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 pl-2">
                    <div className="truncate text-[#0F1419] dark:text-[#F4F0E7]">{g.title}</div>
                    <div className="text-[10px] text-[#7B8885] truncate font-mono">{g.category} · {g.badge}</div>
                  </div>
                  <ArrowLeft className="w-3 h-3 text-[#7B8885] shrink-0" />
                </button>
              ))
            ) : (
              <div className="p-3 text-center text-xs text-[#7B8885]">
                لا توجد أدلة مطابقة لبحثك: "{activeSearch}"
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Knowledge Content Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 font-sans-arabic text-sm leading-relaxed scrollbar-thin">

        {/* Section 1: ما هو هذا المفهوم بالضبط؟ */}
        <section className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20">
              <Compass className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
              1. ما هو هذا المفهوم أو الأداة بالضبط؟ (التعريف الدقيق)
            </h4>
          </div>
          <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed pr-1 whitespace-pre-line">
            {activeGuide.whatIsIt}
          </p>
        </section>

        {/* Section 2: في ماذا أحتاجه؟ */}
        <section className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] space-y-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20">
              <Target className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
              2. في ماذا أحتاجه ولماذا يستخدمه المشروع؟ (الجدوى البحثية)
            </h4>
          </div>
          <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed pr-1 whitespace-pre-line">
            {activeGuide.whyDoINeedIt}
          </p>
        </section>

        {/* Section 3: كيف حُسبت النتائج والأرقام؟ (المنهجية والمعادلات) */}
        <section className="p-4 rounded-[8px] border border-[#B8935F]/40 dark:border-[#B8935F]/30 bg-[#FAF7F0] dark:bg-[#1B2927] space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-[6px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/40">
              <Cpu className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-[#8C6B37] dark:text-[#C5A16A]">
              3. كيف حُسبت النتائج والأرقام؟ (المعادلات والخوارزميات)
            </h4>
          </div>
          <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed whitespace-pre-line">
            {activeGuide.howAreResultsCalculated}
          </div>
        </section>

        {/* Section 4: القيود المنهجية والمحاذير التفسيرية (ما تقيسه الأداة وما لا تثبته) */}
        {activeGuide.limitationsAndCaveats && (
          <section className="p-4 rounded-[8px] border border-[#B45309]/30 bg-[#FEF3C7]/30 dark:bg-[#78350F]/20 space-y-2">
            <div className="flex items-center gap-2 text-[#B45309] dark:text-[#FBBF24]">
              <div className="p-1.5 rounded-[6px] bg-[#B45309]/15 border border-[#B45309]/30">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-sm">
                4. القيود المنهجية والمحاذير التفسيرية (ما تقيسه الأداة وما لا تثبته)
              </h4>
            </div>
            <p className="text-sm text-[#92400E] dark:text-[#FDE68A] leading-relaxed pr-1 whitespace-pre-line">
              {activeGuide.limitationsAndCaveats}
            </p>
          </section>
        )}

        {/* Section 5: إرشادات وتطبيقات عملية */}
        {activeGuide.keyInsights && activeGuide.keyInsights.length > 0 && (
          <section className="space-y-2">
            <h4 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
              <span>5. إرشادات وتطبيقات عملية لاستثمار هذا المفهوم:</span>
            </h4>
            <div className="grid grid-cols-1 gap-2">
              {activeGuide.keyInsights.map((insight, idx) => (
                <div 
                  key={idx}
                  className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] flex items-start gap-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC]"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-5">{insight}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section 6: مثال تطبيقي توضيحي */}
        {activeGuide.exampleNote && (
          <section className="p-3.5 rounded-[8px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#1D2B28] text-xs space-y-1">
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] block">
              6. مثال تطبيقي توضيحي:
            </span>
            <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              {activeGuide.exampleNote}
            </p>
          </section>
        )}

        {/* Section 7: Related Guides Switcher */}
        {relatedGuides.length > 0 && (
          <section className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
            <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#B8935F]" />
              استعلامات وأدلة ذات صلة مباشرة:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
              {relatedGuides.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => selectGuide(g.id)}
                  className="text-right p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-xs transition-colors flex items-center justify-between group cursor-pointer"
                >
                  <div className="min-w-0 flex-1 pl-2">
                    <div className="font-bold truncate text-[11px] text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A]">
                      {g.title}
                    </div>
                    <div className="text-[10px] text-[#7B8885] truncate font-mono">
                      {g.badge}
                    </div>
                  </div>
                  <ArrowLeft className="w-3 h-3 text-[#7B8885] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}

      </div>

      {/* Footer */}
      <footer className="p-3 px-5 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-center justify-between text-xs font-mono text-[#53605E] dark:text-[#B7C1BC]">
        <span>مختبر بصمة السور · قاعدة المعرفة والرياضيات (35 استعلاماً موثقاً)</span>
        <button
          type="button"
          onClick={closeQuery}
          className="px-3 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#1E2B2A] text-[#0F1419] dark:text-[#F4F0E7] font-bold transition-colors cursor-pointer"
        >
          إغلاق (Esc)
        </button>
      </footer>
    </Drawer>
  );
};
