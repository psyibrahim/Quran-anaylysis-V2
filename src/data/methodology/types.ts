export type MethodologyStatus = 'verified' | 'partial' | 'needs_verification';

export interface MethodologyVariableDef {
  readonly symbol: string;
  readonly meaning: string;
}

export interface MethodologyFormula {
  readonly label: string;
  readonly expression: string;
  readonly variables: readonly MethodologyVariableDef[];
  readonly notes?: string;
}

export interface MethodologyTable {
  readonly caption?: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface MethodologyQuranExample {
  readonly title: string;
  readonly queryOrInput: string;
  readonly quranVerseRef?: string;
  readonly uthmaniSample?: string;
  readonly steps: readonly string[];
  readonly outputSummary: string;
}

export interface MethodologySettingItem {
  readonly name: string;
  readonly defaultValue: string;
  readonly options: string;
  readonly effect: string;
}

export type ThresholdClassification =
  | 'بياني مُستخرج'
  | 'اختيار برمجي'
  | 'افتراض منهجي'
  | 'قرار يدوي أو تجريبي'
  | 'ثابت رياضي';

export interface ThresholdRegistryItem {
  readonly name: string;
  readonly value: string;
  readonly classification: ThresholdClassification;
  readonly scope: string;
  readonly impact: string;
}

export interface MethodologyDivergenceItem {
  readonly documentedClaim: string;
  readonly actualBehavior: string;
  readonly cause: string;
  readonly unresolvedDecision: string;
}

export interface DataSourceSeparation {
  readonly quranText: string;
  readonly preDerivedStats: string;
  readonly lookupAndFallbacks: string;
}

export interface ToolMethodologySpec {
  readonly id: string;
  readonly chapterCode: 'د';
  readonly group: 'overview' | 'comparison' | 'phonetics_endings' | 'structure_mining';
  readonly groupLabel: string;
  readonly title: string;
  readonly roomName: string;
  readonly tabId?: string;
  readonly subToolOf?: string;
  readonly summary: string;
  readonly version: string;
  readonly lastUpdated: string;
  readonly status: MethodologyStatus;
  readonly relatedIds: readonly string[];

  /** 1. الهدف والسؤال البحثي */
  readonly objectiveAndResearchQuestion: string;
  /** 2. البيانات الداخلة ومصدرها */
  readonly inputDataAndSources: string;
  /** فصل مصادر البيانات (النص القرآني، الإحصاءات المشتقة، الجداول المرجعية والقيم الثابتة) */
  readonly dataSourceSeparation?: DataSourceSeparation;
  /** 3. الروايات المدعومة */
  readonly supportedReadings: string;
  /** 4. وحدة التحليل والعد */
  readonly unitOfAnalysisAndCounting: string;
  /** 5. المنهجية التفصيلية خطوة بخطوة */
  readonly stepByStepMethodology: readonly string[];
  /** 6. قواعد التطبيع والمعالجة */
  readonly normalizationAndProcessingRules: readonly string[];
  /** 7. المعادلات الرياضية والإحصائية مع تعريف كل متغير */
  readonly mathematicalFormulas: {
    readonly narrative: string;
    readonly formulas: readonly MethodologyFormula[];
    readonly table?: MethodologyTable;
  };
  /** تصنيف المعايير والعتبات والثوابت والافتراضات المستخدمة */
  readonly thresholdRegistry?: readonly ThresholdRegistryItem[];
  /** 8. قواعد التجميع والتصنيف */
  readonly groupingAndClassificationRules: readonly string[];
  /** 9. الاستبعادات وتأثيرها في النتائج */
  readonly exclusionsAndImpact: string;
  /** 10. الإعدادات الافتراضية والاختيارية */
  readonly defaultAndOptionalSettings: {
    readonly settings: readonly MethodologySettingItem[];
    readonly note?: string;
  };
  /** 11. مثال فعلي قابل لإعادة الحساب */
  readonly recalculableExample: MethodologyQuranExample;
  /** 12. طريقة التحقق والاختبارات (التمييز الصريح بين الاختبار الآلي والمراجعة اللغوية) */
  readonly verificationAndTests: {
    readonly summary: string;
    readonly automatedTests: readonly string[];
    readonly linguisticOrReferenceChecks: readonly string[];
    readonly testFiles: readonly string[];
    readonly verificationTypeNote: string;
  };
  /** 13. القيود والحالات غير المحسومة */
  readonly limitationsAndUnresolved: readonly string[];
  /** سجل التعارضات والفجوات بين التوثيق والتنفيذ الفعلي */
  readonly contradictionsAndDivergences?: readonly MethodologyDivergenceItem[];
  /** 14. المكونات والمحركات والملفات البرمجية المسؤولة عن التنفيذ */
  readonly implementationDetails: {
    readonly components: readonly string[];
    readonly enginesAndUtils: readonly string[];
    readonly dataFiles: readonly string[];
  };
}

export interface ConceptContentBlock {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
  readonly formulas?: readonly MethodologyFormula[];
  readonly examples?: readonly MethodologyQuranExample[];
  readonly tables?: readonly MethodologyTable[];
  readonly calloutNote?: string;
  readonly codeRefs?: readonly string[];
}

export interface ConceptMethodologyDoc {
  readonly id: string;
  readonly chapterCode: 'أ' | 'ب' | 'ج' | 'هـ';
  readonly title: string;
  readonly subtitle: string;
  readonly version: string;
  readonly lastUpdated: string;
  readonly status: MethodologyStatus;
  readonly summary: string;
  readonly relatedIds: readonly string[];
  readonly blocks: readonly ConceptContentBlock[];
}

export type MethodologyCatalogItem =
  | { readonly kind: 'concept'; readonly doc: ConceptMethodologyDoc }
  | { readonly kind: 'tool'; readonly doc: ToolMethodologySpec };

export const METHODOLOGY_STATUS_LABELS: Record<MethodologyStatus, string> = {
  verified: 'موثق ومتحقق',
  partial: 'موثق جزئياً',
  needs_verification: 'يحتاج إلى تحقق',
};
