/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Interactive Tool Guides & Explanations System Types
 * أنماط نظام الأدلة والشروحات التفاعلية الشامل لمشروع بصمة السور
 */

export type ToolGuideSectionId = 
  | 'concept'               // 1. الفكرة
  | 'research-question'     // 2. السؤال البحثي
  | 'usage-steps'           // 3. طريقة الاستخدام
  | 'results-interpretation'; // 4. فهم النتائج

export interface ToolGuideQuestionItem {
  question: string;
  explanation: string;
  exampleQuery?: string;
}

export interface ToolGuideStepItem {
  stepNumber: number;
  title: string;
  description: string;
  controlLabel?: string;
  controlType?: 'select' | 'toggle' | 'button' | 'input' | 'tab' | 'slider';
  tip?: string;
}

export interface ToolGuideOptionComparison {
  name: string;
  meaning: string;
  whenToUse: string;
  example?: string;
}

export interface ToolGuideMetricItem {
  term: string;
  symbol?: string;
  plainMeaning: string;
  technicalDetails?: string;
  interpretationGuide: string; // كيف تفسر إذا كانت القيمة عالية/منخفضة
}

export interface ToolGuideVisualGuideItem {
  element: string; // مثال: "الخلايا الزرقاء الداكنة", "الخط المنقط البرتقالي", "المحور الرأسي"
  meaning: string;
  interpretation: string;
}

export interface ToolGuideRealQueryExample {
  title: string;
  prompt: string;
  actionSteps: string[];
  expectedInsight: string;
}

export interface ToolGuideData {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  badgeText?: string;
  lastUpdated?: string;

  // 1. قسم الفكرة (Concept)
  concept: {
    simpleExplanation: string;
    whyNeedIt: string;
    researchGoal: string;
    distinctiveFeature: string;
    keyPoints: string[];
  };

  // 2. قسم السؤال البحثي (Research Questions)
  researchQuestions: {
    primaryQuestion: string;
    subQuestions: ToolGuideQuestionItem[];
    realWorldQueries: ToolGuideRealQueryExample[];
    scopeAndLimits: {
      answers: string[];
      doesNotAnswer: string[];
    };
  };

  // 3. قسم طريقة الاستخدام (Usage Guide)
  usageGuide: {
    steps: ToolGuideStepItem[];
    optionsExplained?: ToolGuideOptionComparison[];
    executionAndDisplay: {
      howToExecute: string;
      whereResultsAppear: string;
      quickReset?: string;
    };
    proTip?: string;
  };

  // 4. قسم فهم النتائج (Results Interpretation)
  resultsInterpretation: {
    metrics: ToolGuideMetricItem[];
    visuals?: ToolGuideVisualGuideItem[];
    colorPaletteExplanation?: {
      title: string;
      items: { colorCode: string; label: string; meaning: string }[];
    };
    advancedNotes?: string[];
  };

  // 5. الدليل التعليمي المتقدم للأدوات المعقدة (Advanced Educational Masterclass)
  hasAdvancedGuide?: boolean;
  advancedGuide?: AdvancedToolGuideContent;
}

// ==========================================
// أنماط الدليل التعليمي المتقدم (الأقسام السبعة)
// ==========================================

export type AdvancedGuideSectionId =
  | 'conceptual-intro'     // 1. مقدمة مفاهيمية
  | 'research-spectrum'    // 2. السؤال البحثي
  | 'interface-anatomy'    // 3. شرح واجهة الأداة بالتفصيل
  | 'guided-tours'         // 4. جولات تطبيقية
  | 'visual-reading'       // 5. القراءة البصرية للنتائج
  | 'glossary'             // 6. المصطلحات والمفاهيم
  | 'faq-troubleshooting'; // 7. أسئلة شائعة وأخطاء الاستخدام

// 1. مقدمة مفاهيمية
export interface AdvancedConceptualIntro {
  coreConcept: string;           // الفكرة الأساسية بلغة بديهية
  phenomenonExplored: string;    // الظاهرة القرآنية المستكشفة
  whyNeeded: string;             // لماذا نحتاج هذا النوع من التحليل
  distinctionFromPeers: string;  // الفرق بين هذه الأداة والأدوات القريبة
  intuitiveAnalogy: string;      // مثال أو تشبيه حسي مبسط
  historicalOrScholarlyContext?: string; // سياق تاريخي أو بلاغي
}

// 2. السؤال البحثي
export interface AdvancedResearchQuestionItem {
  question: string;
  capabilityLink: string;        // كيف يرتبط هذا السؤال بإمكانات الأداة
  sampleQuery: string;          // صيغة السؤال العملي
  expectedDiscovery: string;    // ما الذي سيكتشفه الباحث
}

export interface AdvancedResearchSpectrum {
  primaryQuestion: string;
  subQuestions: AdvancedResearchQuestionItem[];
  scopeBoundaries: {
    canDiscover: string[];       // ما تجيب عنه الأداة بامتياز
    cannotAnswer: string[];      // حدود الأداة وما لا ينبغي استنتاجه منها
  };
}

// 3. شرح واجهة الأداة بالتفصيل
export interface AdvancedControlItem {
  id: string;
  label: string;
  type: 'menu' | 'selector' | 'button' | 'filter' | 'toggle' | 'slider' | 'zoom-pan' | 'sort' | 'view-switch' | 'input';
  locationInUI: string;          // موقعه الفعلي في واجهة الأداة
  exactFunction: string;         // الوظيفة الدقيقة
  whenToUse: string;             // متى يحتاج المستخدم لاستعماله
  recommendedSetting?: string;   // الإعداد الموصى به لمعظم الأبحاث
  badgeIconName?: string;
}

export interface AdvancedViewModeItem {
  id: string;
  name: string;
  description: string;
  bestFor: string;               // متى تختار هذا العرض دون غيره
}

export interface AdvancedInterfaceAnatomy {
  overviewText: string;
  controls: AdvancedControlItem[];
  viewModes?: AdvancedViewModeItem[];
  specialFeatures?: { title: string; description: string; howToTrigger: string }[];
}

// 4. جولات تطبيقية
export interface AdvancedTourScenario {
  id: string;
  level: 'basic' | 'intermediate' | 'advanced';
  levelLabel: string;
  title: string;
  badgeText: string;
  objective: string;
  targetSettings: { control: string; setting: string }[];
  actionSteps: string[];
  visualOutcome: string;         // ما الذي سيظهر على الشاشة بدقة
  readingGuide: string;          // كيفية قراءة المخرجات
  keyTakeaway: string;
}

export interface AdvancedGuidedTours {
  introText: string;
  tours: AdvancedTourScenario[];
}

// 5. القراءة البصرية للنتائج
export interface AdvancedAxisExplanation {
  axisName: string;              // "المحور الأفقي X", "المحور الرأسي Y", "المحاور الشعاعية"
  dataRepresented: string;
  readingDirection: string;      // من اليمين لليسار، من الأسفل للأعلى...
  scaleType: string;             // خطي، نسبي، لوغاريتمي...
}

export interface AdvancedColorPaletteExplanation {
  paletteName: string;
  concept: string;               // لماذا اختيرت هذه الألوان
  colorStops: {
    colorHex: string;
    label: string;
    rangeValue: string;
    meaning: string;
  }[];
}

export interface AdvancedChartVisualElement {
  elementName: string;           // "الخلايا", "النقاط", "الخط المنحني", "مضلع الرادار"
  visualForm: string;            // شكلها
  meaning: string;               // دلالتها
  howToInterpret?: string;       // كيف تفسر التغير في حجمها أو موقعها
}

export interface AdvancedPatternItem {
  patternName: string;           // مثل "تكتل داكن", "انحدار حاد", "خط مستو"
  visualDescription: string;
  analyticalSignificance: string;
  exampleContext: string;
}

export interface AdvancedVisualReading {
  introText: string;
  axes?: AdvancedAxisExplanation[];
  colorPalette?: AdvancedColorPaletteExplanation;
  chartElements: AdvancedChartVisualElement[];
  patterns: AdvancedPatternItem[];
  navigationTips?: string[];
}

// 6. المصطلحات والمفاهيم
export interface AdvancedGlossaryTerm {
  termArabic: string;
  termEnglish?: string;
  symbolOrAbbreviation?: string;
  category: string;              // إحصائي، لساني، عروضي، رسم وضبط...
  simpleDefinition: string;      // تعريف في سطر واحد
  deepExplanation: string;       // تفصيل دقيق
  realWorldQuranicExample?: string;
}

export interface AdvancedGlossary {
  introText: string;
  terms: AdvancedGlossaryTerm[];
}

// 7. أسئلة شائعة وأخطاء الاستخدام
export interface AdvancedFaqItem {
  question: string;
  answer: string;
  tag?: string;
}

export interface AdvancedUsagePitfall {
  mistake: string;
  whyItHappens: string;
  howToAvoid?: string;
  howAvoid?: string;
  type: 'interface_error' | 'misinterpretation' | 'analytical'; // خطأ استخدام واجهة أو خطأ في قراءة الأرقام أو سوء استنتاج
}

export interface AdvancedFaqAndTroubleshooting {
  faqs: AdvancedFaqItem[];
  pitfalls: AdvancedUsagePitfall[];
}

// الحاوية الكلية للدليل المتقدم
export interface AdvancedToolGuideContent {
  toolId: string;
  toolTitle: string;
  masterclassBadge: string;
  estimatedReadTimeMinutes: number;
  learningPrerequisites: string[];
  learningOutcomes: string[];
  
  // الأقسام السبعة
  conceptualIntro: AdvancedConceptualIntro;
  researchSpectrum: AdvancedResearchSpectrum;
  interfaceAnatomy: AdvancedInterfaceAnatomy;
  guidedTours: AdvancedGuidedTours;
  visualReading: AdvancedVisualReading;
  glossary: AdvancedGlossary;
  faqAndTroubleshooting: AdvancedFaqAndTroubleshooting;
}
