import { GENERAL_METHODOLOGY_DOC } from './general';
import { STATISTICAL_STANDARDS_METHODOLOGY_DOC } from './statisticalStandards';
import { UNIFIED_SEARCH_METHODOLOGY_DOC } from './unifiedSearch';
import { CROSS_TOOL_MATRICES_DOC } from './crossToolMatrices';
import { OVERVIEW_ROOMS_SPECS } from './roomsOverview';
import { COMPARISON_ROOMS_SPECS } from './roomsComparison';
import { PHONETICS_AND_ENDINGS_SPECS } from './roomsPhoneticsAndEndings';
import { STRUCTURE_AND_MINING_SPECS } from './roomsStructureAndMining';
import {
  ConceptMethodologyDoc,
  MethodologyCatalogItem,
  ToolMethodologySpec,
} from './types';

export * from './types';
export {
  GENERAL_METHODOLOGY_DOC,
  STATISTICAL_STANDARDS_METHODOLOGY_DOC,
  UNIFIED_SEARCH_METHODOLOGY_DOC,
  CROSS_TOOL_MATRICES_DOC,
  OVERVIEW_ROOMS_SPECS,
  COMPARISON_ROOMS_SPECS,
  PHONETICS_AND_ENDINGS_SPECS,
  STRUCTURE_AND_MINING_SPECS,
};

export interface MethodologySyncMetadata {
  readonly version: string;
  readonly lastUpdated: string;
  readonly syncNotice: string;
}

export const METHODOLOGY_MANUAL_SYNC_INFO: MethodologySyncMetadata = {
  version: '2.3.0',
  lastUpdated: '2026-11-19',
  syncNotice:
    'مرجع علمي محكّم ومحدّث يدوياً بمطابقة دقيقة مع التنفيذ الفعلي داخل التطبيق: يوثّق مصادر البيانات الفعلية ووحدة التحليل وتصنيف العتبات وسجل التعارضات المكشوفة بين الوثائق القديمة والسلوك الفعلي.',
};

export const CONCEPT_CHAPTERS: readonly ConceptMethodologyDoc[] = [
  GENERAL_METHODOLOGY_DOC,
  STATISTICAL_STANDARDS_METHODOLOGY_DOC,
  UNIFIED_SEARCH_METHODOLOGY_DOC,
  CROSS_TOOL_MATRICES_DOC,
];

export const TOOL_METHODOLOGY_SPECS: readonly ToolMethodologySpec[] = [
  ...OVERVIEW_ROOMS_SPECS,
  ...COMPARISON_ROOMS_SPECS,
  ...PHONETICS_AND_ENDINGS_SPECS,
  ...STRUCTURE_AND_MINING_SPECS,
];

export const METHODOLOGY_CATALOG: readonly MethodologyCatalogItem[] = [
  ...CONCEPT_CHAPTERS.slice(0, 3).map((doc) => ({ kind: 'concept' as const, doc })),
  ...TOOL_METHODOLOGY_SPECS.map((doc) => ({ kind: 'tool' as const, doc })),
  { kind: 'concept' as const, doc: CROSS_TOOL_MATRICES_DOC },
];

export interface ToolGroupMeta {
  readonly id: ToolMethodologySpec['group'];
  readonly label: string;
  readonly description: string;
  readonly tools: readonly ToolMethodologySpec[];
}

export const TOOL_GROUPS_META: readonly ToolGroupMeta[] = [
  {
    id: 'overview',
    label: 'القراءة والاستكشاف ومواضع المصحف',
    description: 'لوحة الإحصاءات، قارئ المصحف المزدوج، فهرس السور، نافذة تحليل السورة، وفهرس المواضع.',
    tools: OVERVIEW_ROOMS_SPECS,
  },
  {
    id: 'comparison',
    label: 'المقارنات بين المصحفين والسور والكلمات',
    description: 'مقارنة آيات المصحفين، جدول الفوارق، المكي والمدني، مقارنة السور، مقارنة الكلمات، وتردداتها.',
    tools: COMPARISON_ROOMS_SPECS,
  },
  {
    id: 'phonetics_endings',
    label: 'الحروف والأصوات والتشكيل والفواصل',
    description: 'مصفوفة الحروف والقيم القصوى، رادار المخارج، حركات التشكيل، التوزيع التراكمي، وفواصل الآيات.',
    tools: PHONETICS_AND_ENDINGS_SPECS,
  },
  {
    id: 'structure_mining',
    label: 'البنية اللسانية والتشابه والتنقيب والمعايير',
    description: 'فواتح الحروف والعوائل، مختبر زيف والتنوع المعجمي، التناسب الذهبي، التشابه، عناقيد الصحابة، المتشابهات، والمعايير الإحصائية.',
    tools: STRUCTURE_AND_MINING_SPECS,
  },
];

export function getMethodologyEntryById(id: string): MethodologyCatalogItem | undefined {
  return METHODOLOGY_CATALOG.find((item) => item.doc.id === id);
}

export function getMethodologyEntryByTabId(tabId: string): ToolMethodologySpec | undefined {
  return TOOL_METHODOLOGY_SPECS.find((t) => t.tabId === tabId);
}

function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

function collectConceptSearchText(doc: ConceptMethodologyDoc): string {
  const parts: string[] = [doc.chapterCode, doc.title, doc.subtitle, doc.summary];
  for (const block of doc.blocks) {
    parts.push(block.heading, ...block.paragraphs);
    if (block.bullets) parts.push(...block.bullets);
    if (block.calloutNote) parts.push(block.calloutNote);
    if (block.formulas) {
      for (const f of block.formulas) {
        parts.push(f.label, f.expression, f.notes ?? '', ...f.variables.map((v) => `${v.symbol} ${v.meaning}`));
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

function collectToolSearchText(doc: ToolMethodologySpec): string {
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
      ? doc.thresholdRegistry.flatMap((t) => [t.name, t.value, t.classification, t.scope, t.impact])
      : []),
    ...doc.groupingAndClassificationRules,
    doc.exclusionsAndImpact,
    ...doc.defaultAndOptionalSettings.settings.flatMap((s) => [s.name, s.defaultValue, s.options, s.effect]),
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

export function searchMethodologyCatalog(query: string): readonly MethodologyCatalogItem[] {
  const needle = normalizeForSearch(query);
  if (!needle) return METHODOLOGY_CATALOG;
  return METHODOLOGY_CATALOG.filter((item) => {
    const haystack =
      item.kind === 'concept'
        ? collectConceptSearchText(item.doc)
        : collectToolSearchText(item.doc);
    return normalizeForSearch(haystack).includes(needle);
  });
}
