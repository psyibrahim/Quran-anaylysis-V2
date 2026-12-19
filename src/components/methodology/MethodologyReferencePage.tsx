import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Search,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Code2,
  FlaskConical,
  AlertTriangle,
  Calculator,
  SlidersHorizontal,
  Layers,
  Menu,
  CheckCircle2,
  FileText,
  Sparkles,
} from 'lucide-react';
import {
  CONCEPT_CHAPTERS,
  TOOL_METHODOLOGY_SPECS,
  TOOL_GROUPS_META,
  METHODOLOGY_CATALOG,
  METHODOLOGY_MANUAL_SYNC_INFO,
  METHODOLOGY_STATUS_LABELS,
  getMethodologyEntryById,
  getMethodologyEntryByTabId,
  ConceptMethodologyDoc,
  ToolMethodologySpec,
  MethodologyCatalogItem,
  MethodologyFormula,
  MethodologyQuranExample,
  MethodologyTable,
  MethodologyStatus,
  ThresholdClassification,
} from '../../data/methodology';
import {
  getSharedSearchEngine,
  loadActiveOrthographicRules,
  OrthographicRulesConfig,
  parseSearchQuery,
  resolveOrthographicRules,
} from '../../search';

function collectConceptAcademicSearchText(doc: ConceptMethodologyDoc): string {
  const parts: string[] = [doc.chapterCode, doc.title, doc.subtitle, doc.summary];
  for (const block of doc.blocks) {
    parts.push(block.heading, ...block.paragraphs);
    if (block.bullets) parts.push(...block.bullets);
    if (block.calloutNote) parts.push(block.calloutNote);
    if (block.formulas) {
      for (const f of block.formulas) {
        parts.push(
          f.label,
          f.expression,
          f.notes ?? '',
          ...f.variables.map((v) => `${v.symbol} ${v.meaning}`)
        );
      }
    }
    if (block.examples) {
      for (const ex of block.examples) {
        parts.push(ex.title, ex.queryOrInput, ex.outputSummary, ...ex.steps);
      }
    }
    if (block.tables) {
      for (const tbl of block.tables) {
        parts.push(tbl.caption ?? '', ...tbl.headers, ...tbl.rows.flat());
      }
    }
  }
  return parts.join(' ');
}

function collectToolAcademicSearchText(doc: ToolMethodologySpec): string {
  const parts: string[] = [
    doc.title,
    doc.roomName,
    doc.groupLabel,
    doc.summary,
    doc.objectiveAndResearchQuestion,
    doc.inputDataAndSources,
    ...(doc.dataSourceSeparation
      ? [
          doc.dataSourceSeparation.quranText,
          doc.dataSourceSeparation.preDerivedStats,
          doc.dataSourceSeparation.lookupAndFallbacks,
        ]
      : []),
    doc.supportedReadings,
    doc.unitOfAnalysisAndCounting,
    ...doc.stepByStepMethodology,
    ...doc.normalizationAndProcessingRules,
    doc.mathematicalFormulas.narrative,
    ...doc.mathematicalFormulas.formulas.flatMap((f) => [
      f.label,
      f.expression,
      f.notes ?? '',
      ...f.variables.map((v) => `${v.symbol} ${v.meaning}`),
    ]),
    ...(doc.thresholdRegistry
      ? doc.thresholdRegistry.flatMap((t) => [
          t.name,
          t.value,
          t.classification,
          t.scope,
          t.impact,
        ])
      : []),
    ...doc.groupingAndClassificationRules,
    doc.exclusionsAndImpact,
    ...doc.defaultAndOptionalSettings.settings.flatMap((s) => [
      s.name,
      s.defaultValue,
      s.options,
      s.effect,
    ]),
    doc.recalculableExample.title,
    doc.recalculableExample.queryOrInput,
    doc.recalculableExample.outputSummary,
    ...doc.recalculableExample.steps,
    doc.verificationAndTests.summary,
    ...doc.verificationAndTests.automatedTests,
    ...doc.verificationAndTests.linguisticOrReferenceChecks,
    ...doc.limitationsAndUnresolved,
    ...(doc.contradictionsAndDivergences
      ? doc.contradictionsAndDivergences.flatMap((d) => [
          d.documentedClaim,
          d.actualBehavior,
          d.cause,
          d.unresolvedDecision,
        ])
      : []),
  ];
  return parts.join(' ');
}

const METHODOLOGY_PROSE_SEPARATOR_REGEX = /[\u2010-\u2015()[\]{}«»"':;،؛,.!?؟/]+/g;

const METHODOLOGY_ACADEMIC_HAYSTACKS = new Map<
  string,
  { raw: string; spaced: string }
>(
  METHODOLOGY_CATALOG.map((item) => {
    const raw = (
      item.kind === 'concept'
        ? collectConceptAcademicSearchText(item.doc)
        : collectToolAcademicSearchText(item.doc)
    ).toLowerCase();
    const spaced = raw.replace(METHODOLOGY_PROSE_SEPARATOR_REGEX, ' ').replace(/\s+/g, ' ');
    return [item.doc.id, { raw, spaced }];
  })
);

export function filterMethodologyCatalog(
  searchQuery: string,
  statusFilter: 'all' | MethodologyStatus = 'all',
  orthographicRules?: Partial<OrthographicRulesConfig>
): readonly MethodologyCatalogItem[] {
  const trimmed = searchQuery.trim();
  let base: readonly MethodologyCatalogItem[] = METHODOLOGY_CATALOG;

  if (trimmed) {
    const parsed = parseSearchQuery(searchQuery);
    if (parsed.kind === 'invalid') {
      base = [];
    } else if (parsed.kind !== 'empty') {
      const resolvedRules: OrthographicRulesConfig = {
        ...resolveOrthographicRules(orthographicRules ?? loadActiveOrthographicRules()),
        matchScope: 'partial',
      };
      const engine = getSharedSearchEngine();
      const normalizedQuery = searchQuery.toLowerCase();
      base = METHODOLOGY_CATALOG.filter((item) => {
        const entry = METHODOLOGY_ACADEMIC_HAYSTACKS.get(item.doc.id);
        if (!entry) return false;
        return (
          engine.isTextMatch(entry.raw, normalizedQuery, {
            mode: 'orthographic',
            orthographicRules: resolvedRules,
            dotlessSearch: false,
          }) ||
          engine.isTextMatch(entry.spaced, normalizedQuery, {
            mode: 'orthographic',
            orthographicRules: resolvedRules,
            dotlessSearch: false,
          })
        );
      });
    }
  }

  if (statusFilter === 'all') return base;
  return base.filter((item) => item.doc.status === statusFilter);
}

export interface MethodologyReferencePageProps {
  onBack: () => void;
  currentAppTab?: string;
  currentAppTabLabel?: string;
}

type SelectedView = { kind: 'overview' } | { kind: 'entry'; id: string };
type ReferenceViewMode = 'academic' | 'developer';

const ACADEMIC_TOOL_SECTIONS: readonly { key: string; num: number; label: string }[] = [
  { key: 's1', num: 1, label: 'الهدف والسؤال البحثي' },
  { key: 's2', num: 2, label: 'البيانات الداخلة ومصدرها' },
  { key: 's3', num: 3, label: 'الروايات المدعومة' },
  { key: 's4', num: 4, label: 'وحدة التحليل والعد' },
  { key: 's5', num: 5, label: 'المنهجية التفصيلية خطوة بخطوة' },
  { key: 's6', num: 6, label: 'قواعد التطبيع والمعالجة' },
  { key: 's7', num: 7, label: 'المعادلات الرياضية والإحصائية وتعريف المتغيرات' },
  { key: 's8', num: 8, label: 'قواعد التجميع والتصنيف' },
  { key: 's9', num: 9, label: 'الاستبعادات وتأثيرها في النتائج' },
  { key: 's10', num: 10, label: 'الإعدادات الافتراضية والاختيارية' },
  { key: 's11', num: 11, label: 'مثال فعلي قابل لإعادة الحساب' },
  { key: 's12', num: 12, label: 'طرائق التحقق والضبط العلمي' },
  { key: 's13', num: 13, label: 'القيود والحالات غير المحسومة' },
];

const STATUS_STYLE_TEXT: Record<MethodologyStatus, string> = {
  verified: 'text-[#15803D] dark:text-[#22C55E]',
  partial: 'text-[#B45309] dark:text-[#F59E0B]',
  needs_verification: 'text-[#BE123C] dark:text-[#F43F5E]',
};

const THRESHOLD_BADGE_STYLE: Record<ThresholdClassification, string> = {
  'بياني مُستخرج':
    'bg-[#E8F1EF] dark:bg-[#16312E] text-[#1A5C5C] dark:text-[#7CD4CE] border-[#B6D4CE] dark:border-[#2C5954]',
  'ثابت رياضي':
    'bg-[#F0ECE2] dark:bg-[#232A29] text-[#3E4C4A] dark:text-[#D5D1C5] border-[#D7CFC0] dark:border-[#3A4745]',
  'اختيار برمجي':
    'bg-[#EFF3F8] dark:bg-[#192634] text-[#284E73] dark:text-[#93C5FD] border-[#C9D8E8] dark:border-[#2B435B]',
  'افتراض منهجي':
    'bg-[#F7F1E4] dark:bg-[#2D2518] text-[#8E6526] dark:text-[#E7C386] border-[#DFCCA8] dark:border-[#564526]',
  'قرار يدوي أو تجريبي':
    'bg-[#F9EDEE] dark:bg-[#2F1A1D] text-[#9B2C3E] dark:text-[#FDA4AF] border-[#E4C2C7] dark:border-[#5D2E35]',
};

const FormulaBlock: React.FC<{ formula: MethodologyFormula }> = ({ formula }) => (
  <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3.5 space-y-2.5">
    <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] font-sans-arabic flex items-center gap-1.5">
      <Calculator className="w-3.5 h-3.5 shrink-0" />
      <span>{formula.label}</span>
    </div>
    <div
      dir="ltr"
      className="font-mono text-xs text-[#0F1419] dark:text-[#F4F0E7] bg-[#FBF9F2] dark:bg-[#172322] border border-[#E8E2D6] dark:border-[#23302D] rounded-[4px] px-3 py-2.5 overflow-x-auto tabular-nums leading-relaxed text-left"
    >
      {formula.expression}
    </div>
    {formula.variables.length > 0 && (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-0.5 text-xs">
        {formula.variables.map((v, idx) => (
          <div key={idx} className="flex items-baseline gap-2 min-w-0">
            <code
              dir="ltr"
              className="font-mono text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] shrink-0"
            >
              {v.symbol}
            </code>
            <span className="text-[#7B8885]">:</span>
            <span className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">{v.meaning}</span>
          </div>
        ))}
      </div>
    )}
    {formula.notes && (
      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] border-t border-[#E8E2D6] dark:border-[#23302D] pt-2 leading-relaxed">
        {formula.notes}
      </p>
    )}
  </div>
);

const TableBlock: React.FC<{ table: MethodologyTable }> = ({ table }) => (
  <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
    {table.caption && (
      <div className="px-3.5 py-2 border-b border-[#E8E2D6] dark:border-[#23302D] bg-[#F1ECE0]/60 dark:bg-[#142825] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
        {table.caption}
      </div>
    )}
    <div className="overflow-x-auto">
      <table className="w-full text-right border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            {table.headers.map((header, idx) => (
              <th
                key={idx}
                className="px-3 py-2 font-bold text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap font-sans-arabic"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
          {table.rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className="hover:bg-[#F7F4EA]/70 dark:hover:bg-[#121C1B]/60 transition-colors"
            >
              {row.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  className="px-3 py-2 text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed align-top min-w-[110px]"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const ExampleBlock: React.FC<{ example: MethodologyQuranExample }> = ({ example }) => (
  <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F2E8]/60 dark:bg-[#14201E] p-3.5 space-y-2.5">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
      <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A] shrink-0" />
        <span>{example.title}</span>
      </div>
      {example.quranVerseRef && (
        <span className="font-mono text-[11px] text-[#7B8885] dark:text-[#B7C1BC] tabular-nums">
          {example.quranVerseRef}
        </span>
      )}
    </div>

    <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المدخل / الاستعلام: </span>
      <span className="font-mono text-[#1A5C5C] dark:text-[#C5A16A]">{example.queryOrInput}</span>
    </div>

    {example.uthmaniSample && (
      <div
        dir="rtl"
        className="font-quran-hafs text-base sm:text-lg leading-loose text-[#0F1419] dark:text-[#F4F0E7] bg-[#FBF9F2] dark:bg-[#172322] border border-[#E8E2D6] dark:border-[#23302D] rounded-[4px] px-3 py-2"
      >
        {example.uthmaniSample}
      </div>
    )}

    <ol className="space-y-1.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] list-decimal list-inside leading-[1.85]">
      {example.steps.map((step, idx) => (
        <li key={idx} className="leading-[1.85]">
          {step}
        </li>
      ))}
    </ol>

    <div className="text-xs pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-[#1A5C5C] dark:text-[#C5A16A] font-medium leading-relaxed">
      <span className="font-bold">النتيجة المحسوبة: </span>
      {example.outputSummary}
    </div>
  </div>
);

export const MethodologyReferencePage: React.FC<MethodologyReferencePageProps> = ({
  onBack,
  currentAppTab,
  currentAppTabLabel,
}) => {
  const [viewMode, setViewMode] = useState<ReferenceViewMode>('academic');
  const [selectedView, setSelectedView] = useState<SelectedView>({ kind: 'overview' });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MethodologyStatus>('all');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  // Per-tool open sections state (default all 13 academic sections open)
  const [openToolSections, setOpenToolSections] = useState<Set<string>>(
    () => new Set(ACADEMIC_TOOL_SECTIONS.map((s) => s.key))
  );
  // Collapsible concept blocks (default all open)
  const [collapsedConceptBlocks, setCollapsedConceptBlocks] = useState<Set<string>>(() => new Set());
  // Collapsible TOC tool groups
  const [openTocGroups, setOpenTocGroups] = useState<Set<string>>(
    () => new Set(TOOL_GROUPS_META.map((g) => g.id))
  );

  const contentTopRef = useRef<HTMLDivElement>(null);

  const currentTabSpec = useMemo(
    () => (currentAppTab ? getMethodologyEntryByTabId(currentAppTab) : undefined),
    [currentAppTab]
  );

  const filteredCatalog = useMemo(() => {
    const activeRules = loadActiveOrthographicRules();
    return filterMethodologyCatalog(searchQuery, statusFilter, activeRules);
  }, [searchQuery, statusFilter]);

  const filteredIds = useMemo(
    () => new Set(filteredCatalog.map((i) => i.doc.id)),
    [filteredCatalog]
  );

  const selectedEntry = useMemo(() => {
    if (selectedView.kind !== 'entry') return undefined;
    return getMethodologyEntryById(selectedView.id);
  }, [selectedView]);

  const currentCatalogIndex = useMemo(() => {
    if (selectedView.kind !== 'entry') return -1;
    return METHODOLOGY_CATALOG.findIndex((i) => i.doc.id === selectedView.id);
  }, [selectedView]);

  const prevEntry = currentCatalogIndex > 0 ? METHODOLOGY_CATALOG[currentCatalogIndex - 1] : undefined;
  const nextEntry =
    currentCatalogIndex >= 0 && currentCatalogIndex < METHODOLOGY_CATALOG.length - 1
      ? METHODOLOGY_CATALOG[currentCatalogIndex + 1]
      : undefined;

  const navigateToEntry = (id: string) => {
    setSelectedView({ kind: 'entry', id });
    setMobileTocOpen(false);
    setOpenToolSections(new Set(ACADEMIC_TOOL_SECTIONS.map((s) => s.key)));
    setCollapsedConceptBlocks(new Set());
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedView, viewMode]);

  const toggleToolSection = (key: string) => {
    setOpenToolSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAllCurrent = () => {
    setOpenToolSections(new Set(ACADEMIC_TOOL_SECTIONS.map((s) => s.key)));
    setCollapsedConceptBlocks(new Set());
  };

  const collapseAllCurrent = () => {
    setOpenToolSections(new Set());
    if (selectedEntry?.kind === 'concept') {
      setCollapsedConceptBlocks(new Set(selectedEntry.doc.blocks.map((b) => b.id)));
    }
  };

  const toggleConceptBlock = (blockId: string) => {
    setCollapsedConceptBlocks((prev) => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  };

  const toggleTocGroup = (groupId: string) => {
    setOpenTocGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const isAllToolSectionsOpen = openToolSections.size === ACADEMIC_TOOL_SECTIONS.length;

  const statusCounts = useMemo(() => {
    let verified = 0;
    let partial = 0;
    let needs = 0;
    for (const item of METHODOLOGY_CATALOG) {
      if (item.doc.status === 'verified') verified++;
      else if (item.doc.status === 'partial') partial++;
      else needs++;
    }
    return { verified, partial, needs, total: METHODOLOGY_CATALOG.length };
  }, []);

  const renderRelatedLinks = (relatedIds: readonly string[]) => {
    if (!relatedIds.length) return null;
    const resolved = relatedIds
      .map((id) => getMethodologyEntryById(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (!resolved.length) return null;

    return (
      <div className="border-t border-[#DED8C9] dark:border-[#33433F] pt-4 space-y-2">
        <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
          وثائق وأدوات ذات صلة مباشرة:
        </div>
        <div className="flex flex-wrap gap-2">
          {resolved.map((item) => (
            <button
              key={item.doc.id}
              type="button"
              onClick={() => navigateToEntry(item.doc.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] text-xs font-medium text-[#1A5C5C] dark:text-[#C5A16A] transition-colors cursor-pointer"
            >
              <span>
                {item.kind === 'concept'
                  ? `${item.doc.chapterCode}. ${item.doc.title}`
                  : item.doc.roomName}
              </span>
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderConceptDoc = (doc: ConceptMethodologyDoc) => (
    <article className="space-y-6">
      {/* Chapter Header */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              القسم {doc.chapterCode}
            </span>
            <span className="text-[#B8935F]">·</span>
            <span className={STATUS_STYLE_TEXT[doc.status] + ' font-bold'}>
              {METHODOLOGY_STATUS_LABELS[doc.status]}
            </span>
            <span className="text-[#B8935F]">·</span>
            <span className="font-mono tabular-nums">v{doc.version}</span>
            <span className="text-[#B8935F]">·</span>
            <span className="font-mono tabular-nums">{doc.lastUpdated}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAllCurrent}
              className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              توسيع الكل
            </button>
            <button
              type="button"
              onClick={collapseAllCurrent}
              className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              طي الكل
            </button>
          </div>
        </div>

        <h2 className="font-heading text-2xl font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
          {doc.chapterCode}. {doc.title}
        </h2>
        <p className="text-xs sm:leading-[var(--text-sm--line-height)] text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
          {doc.subtitle}
        </p>
        <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-[1.85] max-w-[78ch]">
          {doc.summary}
        </p>

        {/* Quick Intra-Chapter Anchors */}
        <div className="border-t border-[#E8E2D6] dark:border-[#23302D] pt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
          {doc.blocks.map((block, bIdx) => (
            <a
              key={block.id}
              href={`#block-${block.id}`}
              onClick={(e) => {
                e.preventDefault();
                if (collapsedConceptBlocks.has(block.id)) {
                  toggleConceptBlock(block.id);
                }
                const el = document.getElementById(`block-${block.id}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="text-[#1A5C5C] dark:text-[#C5A16A] hover:underline font-medium"
            >
              {bIdx + 1}. {block.heading}
            </a>
          ))}
        </div>
      </header>

      {/* Concept Content Blocks */}
      <div className="space-y-4">
        {doc.blocks.map((block, bIdx) => {
          const isCollapsed = collapsedConceptBlocks.has(block.id);
          return (
            <section
              key={block.id}
              id={`block-${block.id}`}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleConceptBlock(block.id)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-[#F7F4EA]/70 dark:hover:bg-[#121C1B]/50 transition-colors cursor-pointer"
                aria-expanded={!isCollapsed}
              >
                <h3 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                  <span className="font-mono text-sm text-[#B8935F] dark:text-[#C5A16A] ml-2">
                    {String(bIdx + 1).padStart(2, '0')}
                  </span>
                  {block.heading}
                </h3>
                <ChevronDown
                  className={`w-4 h-4 text-[#7B8885] shrink-0 transition-transform duration-150 ${
                    isCollapsed ? '' : 'rotate-180'
                  }`}
                />
              </button>

              {!isCollapsed && (
                <div className="px-5 pb-5 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-4">
                  <div className="space-y-3 max-w-[78ch]">
                    {block.paragraphs.map((p, pIdx) => (
                      <p
                        key={pIdx}
                        className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9]"
                      >
                        {p}
                      </p>
                    ))}
                  </div>

                  {block.bullets && block.bullets.length > 0 && (
                    <ul className="space-y-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] max-w-[78ch] pr-4 list-disc">
                      {block.bullets.map((bullet, idx) => (
                        <li key={idx} className="leading-[1.85] text-[#53605E] dark:text-[#B7C1BC]">
                          <span className="text-[#0F1419] dark:text-[#F4F0E7]">{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {block.formulas && block.formulas.length > 0 && (
                    <div className="space-y-3">
                      {block.formulas.map((f, idx) => (
                        <FormulaBlock key={idx} formula={f} />
                      ))}
                    </div>
                  )}

                  {block.tables && block.tables.length > 0 && (
                    <div className="space-y-3">
                      {block.tables.map((t, idx) => (
                        <TableBlock key={idx} table={t} />
                      ))}
                    </div>
                  )}

                  {block.examples && block.examples.length > 0 && (
                    <div className="space-y-3">
                      {block.examples.map((ex, idx) => (
                        <ExampleBlock key={idx} example={ex} />
                      ))}
                    </div>
                  )}

                  {block.calloutNote && (
                    <div className="rounded-[6px] border border-[#B8935F]/45 dark:border-[#C5A16A]/45 bg-[#F7F2E8]/80 dark:bg-[#262118]/60 px-3.5 py-2.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-[1.85]">
                      <span className="font-bold text-[#A07E4D] dark:text-[#C5A16A]">تنبيه منهجي: </span>
                      {block.calloutNote}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Cross Links */}
      <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5">
        {renderRelatedLinks(doc.relatedIds)}
      </div>
    </article>
  );

  const renderToolSectionBody = (spec: ToolMethodologySpec, key: string) => {
    switch (key) {
      case 's1':
        return (
          <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
            {spec.objectiveAndResearchQuestion}
          </p>
        );
      case 's2':
        return (
          <div className="space-y-3">
            <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
              {spec.inputDataAndSources}
            </p>
            {spec.dataSourceSeparation && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    مصدر النص القرآني
                  </div>
                  <p className="text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-[1.75]">
                    {spec.dataSourceSeparation.quranText}
                  </p>
                </div>
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    الإحصاءات المشتقة مسبقاً
                  </div>
                  <p className="text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-[1.75]">
                    {spec.dataSourceSeparation.preDerivedStats}
                  </p>
                </div>
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3 space-y-1">
                  <div className="text-[11px] font-bold text-[#A07E4D] dark:text-[#C5A16A]">
                    الجداول المرجعية والقيم الثابتة
                  </div>
                  <p className="text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-[1.75]">
                    {spec.dataSourceSeparation.lookupAndFallbacks}
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      case 's3':
        return (
          <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
            {spec.supportedReadings}
          </p>
        );
      case 's4':
        return (
          <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
            {spec.unitOfAnalysisAndCounting}
          </p>
        );
      case 's5':
        return (
          <ol className="space-y-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.85] max-w-[78ch]">
            {spec.stepByStepMethodology.map((step, idx) => (
              <li key={idx} className="leading-[1.85]">
                {step}
              </li>
            ))}
          </ol>
        );
      case 's6':
        return (
          <ul className="space-y-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] pr-4 list-disc max-w-[78ch]">
            {spec.normalizationAndProcessingRules.map((rule, idx) => (
              <li key={idx} className="leading-[1.85]">
                {rule}
              </li>
            ))}
          </ul>
        );
      case 's7':
        return (
          <div className="space-y-3">
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-[1.85] max-w-[78ch]">
              {spec.mathematicalFormulas.narrative}
            </p>
            {spec.mathematicalFormulas.formulas.length > 0 && (
              <div className="space-y-3">
                {spec.mathematicalFormulas.formulas.map((f, idx) => (
                  <FormulaBlock key={idx} formula={f} />
                ))}
              </div>
            )}
            {spec.mathematicalFormulas.table && (
              <TableBlock table={spec.mathematicalFormulas.table} />
            )}
            {spec.thresholdRegistry && spec.thresholdRegistry.length > 0 && (
              <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA]/60 dark:bg-[#101817] p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>تصنيف الثوابت والعتبات والمعايير المطبّقة</span>
                </div>
                <div className="space-y-2">
                  {spec.thresholdRegistry.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {item.name}
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[4px] border text-[11px] font-bold ${THRESHOLD_BADGE_STYLE[item.classification]}`}
                        >
                          {item.classification}
                        </span>
                      </div>
                      <div className="text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                        القيمة / الضابط: <span className="text-[#0F1419] dark:text-[#F4F0E7]">{item.value}</span>
                      </div>
                      <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-[1.75]">
                        <span>النطاق: {item.scope} — </span>
                        <span>الأثر: {item.impact}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      case 's8':
        return (
          <ul className="space-y-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] pr-4 list-disc max-w-[78ch]">
            {spec.groupingAndClassificationRules.map((rule, idx) => (
              <li key={idx} className="leading-[1.85]">
                {rule}
              </li>
            ))}
          </ul>
        );
      case 's9':
        return (
          <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
            {spec.exclusionsAndImpact}
          </p>
        );
      case 's10':
        return (
          <div className="space-y-3">
            {spec.defaultAndOptionalSettings.settings.length > 0 && (
              <TableBlock
                table={{
                  headers: ['الإعداد / الخيار', 'القيمة الافتراضية', 'الخيارات المتاحة', 'الأثر التحليلي في النتائج'],
                  rows: spec.defaultAndOptionalSettings.settings.map((s) => [
                    s.name,
                    s.defaultValue,
                    s.options,
                    s.effect,
                  ]),
                }}
              />
            )}
            {spec.defaultAndOptionalSettings.note && (
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                {spec.defaultAndOptionalSettings.note}
              </p>
            )}
          </div>
        );
      case 's11':
        return <ExampleBlock example={spec.recalculableExample} />;
      case 's12':
        return (
          <div className="space-y-3 text-xs">
            <p className="text-[#0F1419] dark:text-[#F4F0E7] leading-[1.85] max-w-[78ch]">
              {spec.verificationAndTests.summary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3.5 space-y-2">
                <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                  <span>التحقق الحسابي والاتساق الآلي</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] pr-4 list-disc leading-relaxed">
                  {spec.verificationAndTests.automatedTests.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-3.5 space-y-2">
                <div className="text-xs font-bold text-[#A07E4D] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>المراجعات اللغوية والمرجعية</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] pr-4 list-disc leading-relaxed">
                  {spec.verificationAndTests.linguisticOrReferenceChecks.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">طبيعة الضبط العلمي: </span>
              {spec.verificationAndTests.verificationTypeNote}
            </div>
          </div>
        );
      case 's13':
        return (
          <div className="space-y-4">
            <ul className="space-y-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] pr-4 list-disc max-w-[78ch]">
              {spec.limitationsAndUnresolved.map((lim, idx) => (
                <li key={idx} className="leading-[1.85]">
                  {lim}
                </li>
              ))}
            </ul>
            {spec.contradictionsAndDivergences && spec.contradictionsAndDivergences.length > 0 && (
              <div className="rounded-[6px] border border-[#B8935F]/55 dark:border-[#C5A16A]/50 bg-[#F7F2E8]/85 dark:bg-[#262118]/60 p-3.5 space-y-3">
                <div className="text-xs font-bold text-[#A07E4D] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>سجل التعارضات والفجوات المرصودة بين التوثيق والتنفيذ الفعلي</span>
                </div>
                <div className="space-y-2.5">
                  {spec.contradictionsAndDivergences.map((divItem, idx) => (
                    <div
                      key={idx}
                      className="rounded-[6px] border border-[#DFCCA8] dark:border-[#4B3D24] bg-[#FBF9F2] dark:bg-[#172322] p-3 space-y-1.5 text-xs leading-[1.8]"
                    >
                      <div>
                        <span className="font-bold text-[#9B2C3E] dark:text-[#FDA4AF]">التوثيق أو الافتراض السابق: </span>
                        <span className="text-[#0F1419] dark:text-[#F4F0E7]">{divItem.documentedClaim}</span>
                      </div>
                      <div>
                        <span className="font-bold text-[#1A5C5C] dark:text-[#7CD4CE]">السلوك الفعلي في التطبيق: </span>
                        <span className="text-[#0F1419] dark:text-[#F4F0E7]">{divItem.actualBehavior}</span>
                      </div>
                      <div className="text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">موضع الاختلاف وسببه: </span>
                        <span>{divItem.cause}</span>
                      </div>
                      <div className="text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-bold text-[#A07E4D] dark:text-[#C5A16A]">القرار المنهجي المطلوب / الحالة: </span>
                        <span>{divItem.unresolvedDecision}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  const renderToolDoc = (spec: ToolMethodologySpec) => (
    <article className="space-y-5">
      {/* Tool Header Card */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              د · {spec.groupLabel}
            </span>
            <span className="text-[#B8935F]">·</span>
            <span className={STATUS_STYLE_TEXT[spec.status] + ' font-bold'}>
              {METHODOLOGY_STATUS_LABELS[spec.status]}
            </span>
            <span className="text-[#B8935F]">·</span>
            <span className="font-mono tabular-nums">v{spec.version}</span>
            <span className="text-[#B8935F]">·</span>
            <span className="font-mono tabular-nums">{spec.lastUpdated}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={isAllToolSectionsOpen ? collapseAllCurrent : expandAllCurrent}
              className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#F7F4EA] dark:hover:bg-[#101817] cursor-pointer"
            >
              {isAllToolSectionsOpen ? 'طي كل البنود الـ 13' : 'توسيع كل البنود الـ 13'}
            </button>
          </div>
        </div>

        <h2 className="font-heading text-2xl font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
          {spec.title}
        </h2>
        <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] leading-[1.85] max-w-[78ch]">
          {spec.summary}
        </p>

        {/* Quick 13-section Academic Index */}
        <div className="border-t border-[#E8E2D6] dark:border-[#23302D] pt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-[11px]">
          {ACADEMIC_TOOL_SECTIONS.map((sec) => (
            <a
              key={sec.key}
              href={`#tool-${spec.id}-${sec.key}`}
              onClick={(e) => {
                e.preventDefault();
                setOpenToolSections((prev) => {
                  const next = new Set(prev);
                  next.add(sec.key);
                  return next;
                });
                setTimeout(() => {
                  document
                    .getElementById(`tool-${spec.id}-${sec.key}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 20);
              }}
              className="text-[#53605E] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors"
            >
              <span className="font-mono text-[#B8935F] ml-1">{sec.num}.</span>
              {sec.label}
            </a>
          ))}
        </div>
      </header>

      {/* Sections 1 to 13 (Pure Academic Methodology) */}
      <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
        {ACADEMIC_TOOL_SECTIONS.map((sec) => {
          const isOpen = openToolSections.has(sec.key);
          return (
            <section key={sec.key} id={`tool-${spec.id}-${sec.key}`}>
              <button
                type="button"
                onClick={() => toggleToolSection(sec.key)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-[#F7F4EA]/60 dark:hover:bg-[#121C1B]/50 transition-colors cursor-pointer"
                aria-expanded={isOpen}
              >
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#B8935F] dark:text-[#C5A16A] tabular-nums shrink-0">
                    {String(sec.num).padStart(2, '0')}
                  </span>
                  <h3 className="font-cat-large-body-lg-resp font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                    {sec.label}
                  </h3>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#7B8885] shrink-0 transition-transform duration-150 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-5 pt-1">{renderToolSectionBody(spec, sec.key)}</div>
              )}
            </section>
          );
        })}
      </div>

      {/* Related Methodology Entries */}
      {spec.relatedIds.length > 0 && (
        <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5">
          {renderRelatedLinks(spec.relatedIds)}
        </div>
      )}
    </article>
  );

  const renderOverview = () => (
    <div className="space-y-6">
      {/* Research Charter Card */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            الوثيقة المرجعية المنهجية المعتمدة للتطبيق
          </span>
          <span className="font-mono tabular-nums">
            {statusCounts.verified} موثقة بالكامل · {statusCounts.partial} موثقة جزئياً · المجموع {statusCounts.total}
          </span>
        </div>

        <h2 className="font-heading text-2xl font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
          خارطة المنهجية العلمية والحسابية لتطبيق «بصمة السور»
        </h2>

        <p className="text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-[1.9] max-w-[78ch]">
          يُوثِّق هذا المرجع المستقل البنية المنهجية الكاملة لتطبيق «بصمة السور» انطلاقاً من النصوص القرآنية المعتمدة في القراءتين الكوفية والمدنية، مروراً بمستويات التطبيع اللغوي وتحديد وحدات العدّ والمعايير الإحصائية الثمانية، وانتهاءً بكل غرفة وأداة تحليلية ومعادلاتها وقيودها وطرائق التحقق من اتساقها. الغاية أن يتمكّن أي باحث مستقل من تتبّع أي رقم أو رسم أو نتيجة معروضة في التطبيق وإعادة حسابها نظرياً وإحصائياً دون الحاجة إلى الاطلاع على تفاصيل التنفيذ الهندسي.
        </p>

        <div className="rounded-[6px] border border-[#B8935F]/45 dark:border-[#C5A16A]/45 bg-[#F7F2E8]/75 dark:bg-[#262118]/60 p-3.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] leading-[1.85] space-y-1">
          <div className="font-bold text-[#A07E4D] dark:text-[#C5A16A]">
            إشعار التزامن والمصداقية العلمية
          </div>
          <p>{METHODOLOGY_MANUAL_SYNC_INFO.syncNotice}</p>
        </div>

        {currentTabSpec && (
          <div className="border-t border-[#E8E2D6] dark:border-[#23302D] pt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              كنت تعمل في التطبيق داخل غرفة: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{currentAppTabLabel || currentTabSpec.roomName}</strong>
            </div>
            <button
              type="button"
              onClick={() => navigateToEntry(currentTabSpec.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold hover:bg-[#134747] dark:hover:bg-[#358A85] transition-colors cursor-pointer"
            >
              <span>افتح التوثيق المنهجي لهذه الأداة مباشرة</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Search Results Banner if filtering */}
      {(searchQuery.trim() !== '' || statusFilter !== 'all') && (
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              نتائج البحث والتصفية ({filteredCatalog.length} وثيقة مطابقة)
            </h3>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="text-xs text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
            >
              مسح التصفية
            </button>
          </div>

          {filteredCatalog.length === 0 ? (
            <p className="text-xs text-[#7B8885] py-3">
              لا توجد نتائج مطابقة للاستعلام «{searchQuery}». جرّب كلمات مثل: واو العطف، الألف الخنجرية، ورش، حفص، زيف، جاكار، فاصلة، المكوّنات الرئيسية.
            </p>
          ) : (
            <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
              {filteredCatalog.map((item) => (
                <button
                  key={item.doc.id}
                  type="button"
                  onClick={() => navigateToEntry(item.doc.id)}
                  className="w-full py-2.5 px-2 flex items-start justify-between gap-3 text-right hover:bg-[#F7F4EA] dark:hover:bg-[#101817] rounded-[4px] transition-colors cursor-pointer"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {item.kind === 'concept'
                        ? `${item.doc.chapterCode}. ${item.doc.title}`
                        : `د · ${item.doc.title}`}
                    </div>
                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] line-clamp-1">
                      {item.doc.summary}
                    </div>
                  </div>
                  <span className={`text-[11px] font-medium shrink-0 ${STATUS_STYLE_TEXT[item.doc.status]}`}>
                    {METHODOLOGY_STATUS_LABELS[item.doc.status]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Foundational Chapters Grid (أ، ب، ج، هـ) */}
      <section className="space-y-3">
        <h3 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] px-1">
          أولاً: الفصول التأسيسية والمقارنة الشاملة (أ · ب · ج · هـ)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CONCEPT_CHAPTERS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => navigateToEntry(ch.id)}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 text-right hover:border-[#1A5C5C] dark:hover:border-[#2B7470] transition-colors cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    القسم {ch.chapterCode}
                  </span>
                  <span className={STATUS_STYLE_TEXT[ch.status]}>
                    {METHODOLOGY_STATUS_LABELS[ch.status]}
                  </span>
                </div>
                <h4 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                  {ch.title}
                </h4>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-[1.75] line-clamp-3">
                  {ch.summary}
                </p>
              </div>
              <div className="border-t border-[#E8E2D6] dark:border-[#23302D] pt-2.5 flex items-center justify-between text-[11px] text-[#7B8885] dark:text-[#B7C1BC]">
                <span className="font-mono tabular-nums">{ch.blocks.length} مباحث تفصيلية</span>
                <span className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold inline-flex items-center gap-1">
                  قراءة الفصل
                  <ChevronLeft className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Chapter د: All 23 Rooms & Sub-Tools by Domain */}
      <section className="space-y-4">
        <div className="px-1 space-y-1">
          <h3 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            ثانياً: القسم د — توثيق جميع الغرف والأدوات الفرعية ({TOOL_METHODOLOGY_SPECS.length} أداة وغرفة)
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
            كل وثيقة أداة منظّمة وفق القالب الأكاديمي الموحد من 13 بنداً: الهدف، المصدر، الروايات، وحدة العد، الخطوات، التطبيع، المعادلات، التجميع، الاستبعادات، الإعدادات، مثال قابل لإعادة الحساب، طرائق التحقق والضبط، والقيود المنهجية.
          </p>
        </div>

        <div className="space-y-4">
          {TOOL_GROUPS_META.map((group) => (
            <div
              key={group.id}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E8E2D6] dark:border-[#23302D] bg-[#F1ECE0]/50 dark:bg-[#142825]/60 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h4 className="font-cat-large-body-lg-resp font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {group.label}
                  </h4>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    {group.description}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#7B8885] tabular-nums">
                  {group.tools.length} وحدات
                </span>
              </div>

              <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                {group.tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => navigateToEntry(tool.id)}
                    className="w-full px-4 sm:px-5 py-3 flex items-start justify-between gap-3 text-right hover:bg-[#F7F4EA]/80 dark:hover:bg-[#101817]/70 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {tool.title}
                        </span>
                        {tool.subToolOf && (
                          <span className="text-[11px] text-[#7B8885]">
                            (فرعي من {tool.subToolOf})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] line-clamp-1">
                        {tool.summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-[11px] pt-0.5">
                      <span className={STATUS_STYLE_TEXT[tool.status]}>
                        {METHODOLOGY_STATUS_LABELS[tool.status]}
                      </span>
                      <ChevronLeft className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  const renderSidebarIndex = () => (
    <nav aria-label="فهرس المرجع المنهجي" className="space-y-3 text-xs">
      <button
        type="button"
        onClick={() => {
          setSelectedView({ kind: 'overview' });
          setMobileTocOpen(false);
        }}
        className={`w-full px-3 py-2 rounded-[6px] border text-right font-bold transition-colors cursor-pointer flex items-center justify-between ${
          selectedView.kind === 'overview'
            ? 'border-[#1A5C5C] dark:border-[#2B7470] bg-[#1A5C5C] dark:bg-[#2B7470] text-white'
            : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]'
        }`}
      >
        <span>الفهرس العام وخارطة المرجع</span>
        <BookOpen className="w-3.5 h-3.5 shrink-0" />
      </button>

      {/* Concept Chapters أ، ب، ج */}
      <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-2.5 space-y-1">
        <div className="px-1.5 py-1 text-[11px] font-bold text-[#7B8885] dark:text-[#B7C1BC]">
          الأقسام المنهجية الكلية
        </div>
        {CONCEPT_CHAPTERS.slice(0, 3).map((ch) => {
          const active = selectedView.kind === 'entry' && selectedView.id === ch.id;
          const visible = filteredIds.has(ch.id);
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => navigateToEntry(ch.id)}
              className={`w-full px-2.5 py-1.5 rounded-[5px] text-right transition-colors cursor-pointer flex items-baseline justify-between gap-2 ${
                active
                  ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                  : visible
                    ? 'text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#101817]'
                    : 'text-[#7B8885] opacity-55 hover:opacity-100'
              }`}
            >
              <span className="truncate">
                <span className="font-mono text-[#B8935F] ml-1.5">{ch.chapterCode}.</span>
                {ch.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Chapter د: Tools Grouped */}
      <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-2.5 space-y-2">
        <div className="px-1.5 py-0.5 text-[11px] font-bold text-[#7B8885] dark:text-[#B7C1BC]">
          د. توثيق الغرف والأدوات ({TOOL_METHODOLOGY_SPECS.length})
        </div>
        {TOOL_GROUPS_META.map((group) => {
          const isGroupOpen = openTocGroups.has(group.id);
          return (
            <div key={group.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleTocGroup(group.id)}
                className="w-full px-1.5 py-1 flex items-center justify-between text-right text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
              >
                <span className="truncate">{group.label}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    isGroupOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isGroupOpen && (
                <div className="space-y-0.5 pr-1.5 border-r border-[#E8E2D6] dark:border-[#23302D]">
                  {group.tools.map((tool) => {
                    const active = selectedView.kind === 'entry' && selectedView.id === tool.id;
                    const visible = filteredIds.has(tool.id);
                    const isCurrentWorkspace = Boolean(currentAppTab && tool.tabId === currentAppTab);
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => navigateToEntry(tool.id)}
                        className={`w-full px-2 py-1.5 rounded-[4px] text-right transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                          active
                            ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                            : visible
                              ? 'text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#101817]'
                              : 'text-[#7B8885] opacity-55 hover:opacity-100'
                        }`}
                      >
                        <span className="truncate">{tool.roomName}</span>
                        {isCurrentWorkspace && (
                          <span className="text-[10px] font-mono text-[#B8935F] shrink-0">
                            النشطة
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Concept Chapter هـ */}
      {CONCEPT_CHAPTERS[3] && (() => {
        const ch = CONCEPT_CHAPTERS[3];
        const active = selectedView.kind === 'entry' && selectedView.id === ch.id;
        return (
          <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-2">
            <button
              type="button"
              onClick={() => navigateToEntry(ch.id)}
              className={`w-full px-2.5 py-1.5 rounded-[5px] text-right transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                  : 'text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#101817]'
              }`}
            >
              <span className="font-mono text-[#B8935F] ml-1.5">{ch.chapterCode}.</span>
              {ch.title}
            </button>
          </div>
        );
      })()}
    </nav>
  );

  const renderDeveloperAppendix = () => (
    <div className="space-y-6">
      <section className="rounded-[8px] border border-[#B8935F]/55 dark:border-[#C5A16A]/55 bg-[#FBF9F2] dark:bg-[#172322] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#A07E4D] dark:text-[#C5A16A]">
          <Code2 className="w-4 h-4 shrink-0" />
          <span>قسم تقني مستقل للمطورين — معزول تماماً عن الواجهة الأكاديمية للباحثين</span>
        </div>
        <h2 className="font-heading font-cat-large-h1-resp font-bold text-[#0F1419] dark:text-[#F4F0E7]">
          الملحق التقني للمطورين (خريطة الشيفرة والمحركات ومصادر البيانات والاختبارات)
        </h2>
        <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-[1.85] max-w-[78ch]">
          يضم هذا الملحق المعزول الفهرس الهندسي لملفات التطبيق، ومكوّنات الواجهة، ومحركات المعالجة، ومصفوفات البيانات الخام، ومجموعات الاختبار الآلي المرتبطة بكل فصل وأداة. تم فصله عن الواجهة الأكاديمية التزاماً بمعيار الكتابة البحثية الصافية.
        </p>
      </section>

      {/* Concept Chapters Code Refs */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
          1. المراجع البرمجية للفصول التأسيسية (أ · ب · ج · هـ)
        </h3>
        <div className="space-y-4">
          {CONCEPT_CHAPTERS.map((ch) => (
            <div
              key={ch.id}
              className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#F7F4EA]/60 dark:bg-[#101817]/60 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {ch.chapterCode}. {ch.title}
                </div>
                <code dir="ltr" className="font-mono text-[11px] text-[#7B8885]">
                  id:{ch.id}
                </code>
              </div>
              <div className="space-y-1.5 text-xs">
                {ch.blocks
                  .filter((b) => b.codeRefs && b.codeRefs.length > 0)
                  .map((b) => (
                    <div key={b.id} className="flex flex-wrap items-baseline gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC] font-medium">
                        {b.heading}:
                      </span>
                      {b.codeRefs?.map((ref, idx) => (
                        <code
                          key={idx}
                          dir="ltr"
                          className="font-mono text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] bg-[#FBF9F2] dark:bg-[#172322] border border-[#E8E2D6] dark:border-[#23302D] px-1.5 py-0.5 rounded-[4px]"
                        >
                          {ref}
                        </code>
                      ))}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tool Modules Implementation Inventory */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
          2. الخريطة التنفيذية للغرف والأدوات ({TOOL_METHODOLOGY_SPECS.length} وحدة)
        </h3>
        <div className="space-y-4">
          {TOOL_METHODOLOGY_SPECS.map((spec) => (
            <div
              key={spec.id}
              className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA]/50 dark:bg-[#101817]/50 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
                <div className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {spec.title}
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#7B8885]" dir="ltr">
                  <span>id:{spec.id}</span>
                  {spec.tabId && (
                    <>
                      <span>·</span>
                      <span className="text-[#1A5C5C] dark:text-[#C5A16A]">tab:{spec.tabId}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-[#53605E] dark:text-[#B7C1BC]">Components</div>
                  <ul className="space-y-1 font-mono text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]" dir="ltr">
                    {spec.implementationDetails.components.map((c, idx) => (
                      <li key={idx} className="truncate text-left" title={c}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-[#53605E] dark:text-[#B7C1BC]">Engines & Utils</div>
                  <ul className="space-y-1 font-mono text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]" dir="ltr">
                    {spec.implementationDetails.enginesAndUtils.length > 0 ? (
                      spec.implementationDetails.enginesAndUtils.map((u, idx) => (
                        <li key={idx} className="truncate text-left" title={u}>{u}</li>
                      ))
                    ) : (
                      <li className="text-[#7B8885] text-left">—</li>
                    )}
                  </ul>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-[#53605E] dark:text-[#B7C1BC]">Data Files</div>
                  <ul className="space-y-1 font-mono text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]" dir="ltr">
                    {spec.implementationDetails.dataFiles.length > 0 ? (
                      spec.implementationDetails.dataFiles.map((d, idx) => (
                        <li key={idx} className="truncate text-left" title={d}>{d}</li>
                      ))
                    ) : (
                      <li className="text-[#7B8885] text-left">—</li>
                    )}
                  </ul>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-[#53605E] dark:text-[#B7C1BC]">Automated Test Suites</div>
                  <ul className="space-y-1 font-mono text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]" dir="ltr">
                    {spec.verificationAndTests.testFiles.length > 0 ? (
                      spec.verificationAndTests.testFiles.map((tf, idx) => (
                        <li key={idx} className="truncate text-left" title={tf}>{tf}</li>
                      ))
                    ) : (
                      <li className="text-[#7B8885] text-left">لا يوجد ملف اختبار مخصص</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  return (
    <div
      dir="rtl"
      className="flex-1 w-full bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] transition-colors duration-150"
    >
      <div className="max-w-[1480px] mx-auto px-3 sm:px-5 lg:px-8 py-5 sm:py-6 space-y-5">
        {/* Institutional Page Top Bar */}
        <section
          ref={contentTopRef}
          className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                <span className="font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  مرجع توثيقي علمي مستقل
                </span>
                <span className="text-[#B8935F]">·</span>
                <span>الإصدار {METHODOLOGY_MANUAL_SYNC_INFO.version}</span>
                <span className="text-[#B8935F]">·</span>
                <span>تحديث {METHODOLOGY_MANUAL_SYNC_INFO.lastUpdated}</span>
                <span className="text-[#B8935F]">·</span>
                <span className="font-sans-arabic">توثيق علمي مراجَع يدوياً</span>
              </div>
              <h1 className="font-heading font-cat-large-display-resp font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-tight">
                المرجع المنهجي — بصمة السور
              </h1>
              <p className="text-xs sm:leading-[var(--text-sm--line-height)] text-[#53605E] dark:text-[#B7C1BC]">
                التوثيق العلمي والرياضي والإحصائي واللغوي الشامل لمناهج التحليل والعدّ في التطبيق
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Strict Separation Switcher: Academic Researcher UI vs Developer Technical Appendix */}
              <div
                role="tablist"
                aria-label="نمط عرض المرجع"
                className="inline-flex items-center rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] p-0.5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'academic'}
                  onClick={() => setViewMode('academic')}
                  className={`px-2.5 py-1.5 rounded-[4px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'academic'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  التوثيق الأكاديمي للباحثين
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'developer'}
                  onClick={() => {
                    setViewMode('developer');
                    setMobileTocOpen(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
                    viewMode === 'developer'
                      ? 'bg-[#A07E4D] dark:bg-[#C5A16A] text-white dark:text-[#101817] font-bold'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                  <span>الملحق التقني للمطورين</span>
                </button>
              </div>

              {viewMode === 'academic' && (
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((p) => !p)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                >
                  <Menu className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>الفهرس</span>
                </button>
              )}

              {viewMode === 'academic' && selectedView.kind === 'entry' && (
                <button
                  type="button"
                  onClick={() => setSelectedView({ kind: 'overview' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#B8935F]" />
                  <span>الفهرس العام</span>
                </button>
              )}

              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold hover:bg-[#134747] dark:hover:bg-[#358A85] transition-colors cursor-pointer"
              >
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span>العودة إلى التطبيق</span>
              </button>
            </div>
          </div>

          {/* Search and Verification Status Filter Row (Academic Researcher Mode) */}
          {viewMode === 'academic' && (
            <div className="border-t border-[#E8E2D6] dark:border-[#23302D] pt-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (e.target.value.trim() && selectedView.kind === 'entry') {
                      setSelectedView({ kind: 'overview' });
                    }
                  }}
                  placeholder="ابحث داخل المرجع: اسم الأداة، قاعدة عدّ، معادلة رياضية، مثال قرآني، قيد علمي..."
                  className="w-full pr-9 pl-8 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#101817] text-xs sm:leading-[var(--text-sm--line-height)] text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                    aria-label="مسح البحث"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
                {(
                  [
                    { id: 'all', label: `الكل (${statusCounts.total})` },
                    { id: 'verified', label: `موثق ومتحقق (${statusCounts.verified})` },
                    { id: 'partial', label: `جزئي (${statusCounts.partial})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setSelectedView({ kind: 'overview' });
                    }}
                    className={`px-2.5 py-1.5 rounded-[6px] border transition-colors cursor-pointer ${
                      statusFilter === tab.id
                        ? 'border-[#1A5C5C] dark:border-[#2B7470] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                        : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {viewMode === 'developer' ? (
          renderDeveloperAppendix()
        ) : (
          <>
            {/* Mobile TOC Drawer */}
            {mobileTocOpen && (
              <div className="lg:hidden rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3">
                {renderSidebarIndex()}
              </div>
            )}

            {/* Main 2-Column Editorial Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-6 items-start">
              {/* Desktop Sticky Sidebar */}
              <aside className="hidden lg:block sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto pl-1">
                {renderSidebarIndex()}
              </aside>

              {/* Editorial Content Canvas */}
              <div className="min-w-0 space-y-6">
                {selectedView.kind === 'overview' && renderOverview()}
                {selectedView.kind === 'entry' && selectedEntry?.kind === 'concept' && renderConceptDoc(selectedEntry.doc)}
                {selectedView.kind === 'entry' && selectedEntry?.kind === 'tool' && renderToolDoc(selectedEntry.doc)}

                {/* Sequential Prev / Next Navigation Footer */}
                {selectedView.kind === 'entry' && (prevEntry || nextEntry) && (
                  <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                    {prevEntry ? (
                      <button
                        type="button"
                        onClick={() => navigateToEntry(prevEntry.doc.id)}
                        className="inline-flex items-center gap-2 text-right text-[#1A5C5C] dark:text-[#C5A16A] hover:underline font-bold cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4 shrink-0" />
                        <span>
                          السابق:{' '}
                          {prevEntry.kind === 'concept'
                            ? `${prevEntry.doc.chapterCode}. ${prevEntry.doc.title}`
                            : prevEntry.doc.roomName}
                        </span>
                      </button>
                    ) : (
                      <span />
                    )}

                    {nextEntry && (
                      <button
                        type="button"
                        onClick={() => navigateToEntry(nextEntry.doc.id)}
                        className="inline-flex items-center gap-2 text-left text-[#1A5C5C] dark:text-[#C5A16A] hover:underline font-bold cursor-pointer sm:mr-auto"
                      >
                        <span>
                          التالي:{' '}
                          {nextEntry.kind === 'concept'
                            ? `${nextEntry.doc.chapterCode}. ${nextEntry.doc.title}`
                            : nextEntry.doc.roomName}
                        </span>
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
