/**
 * النواة الإحصائية لمختبر الترددات القرآنية — العقود والأنواع الأساسية
 * - تفصل تماماً بين حفص (الكوفي) وورش (المدني)
 * - تفصل تماماً بين المستوى السطحي الرسومي والمستوى السطحي الإملائي
 * - تفصل الواجهة المعجمية المستقبلية عبر LexicalLemmaProvider المعطل حالياً
 * - تمنع أي إحصاء جذري أو فصل لوازم في المستويين السطحيين
 */

export type Riwayah = 'hafs' | 'warsh';

export type FrequencyLevel = 'graphic' | 'orthographic';

export type UnicodeCharClass =
  | 'diacritic_tashkeel'
  | 'quranic_annotation_mark'
  | 'structural_letter_or_rasm'
  | 'base_arabic_letter';

export interface UnicodeCodepointSpec {
  codepoint: number;
  hex: string;
  char: string;
  nameAr: string;
  classification: UnicodeCharClass;
  strippedInGraphic: boolean;
  notes: string;
}

export interface UnicodeCoverageAuditResult {
  riwayah: Riwayah;
  totalCodepointsChecked: number;
  distinctNonBasicCodepoints: Array<{
    hex: string;
    count: number;
    classification: UnicodeCharClass;
  }>;
  unclassifiedCodepoints: Array<{
    hex: string;
    sampleWord: string;
  }>;
  isComplete: boolean;
}

/**
 * موضع كلمة واحد داخل السجل المركزي الثابت للرواية.
 * لا يتكرر تخزينه عند تغيير سياسات التطبيع الإملائي.
 */
export interface WordOccurrence {
  readonly id: number;
  readonly riwayah: Riwayah;
  readonly surah: number;
  readonly ayah: number;
  readonly wordIndex: number;
  readonly rawText: string;
}

export interface OccurrenceRegistry {
  readonly riwayah: Riwayah;
  readonly totalAyahs: number;
  readonly totalWords: number;
  readonly occurrences: readonly WordOccurrence[];
  getOccurrence(id: number): WordOccurrence | undefined;
}

export type AlefNormalizationPolicy = 'preserve' | 'wasl_only' | 'all_alefs';

export type HamzaSeatPolicy =
  | 'preserve'
  | 'unify_to_standalone_hamza'
  | 'merge_to_carrier_unsafe';

export type TaaMarbutaPolicy = 'separate' | 'unify_to_haa';

export type YaaNormalizationPolicy =
  | 'preserve'
  | 'warsh_yeh_barree_only'
  | 'unify_all';

export type DaggerAlifPolicy = 'preserve' | 'contextual_alif';

export type SmallLettersPolicy = 'preserve' | 'strip_terminal_sila_keep_medial';

export interface OrthographicPolicyConfig {
  alefPolicy: AlefNormalizationPolicy;
  hamzaSeatPolicy: HamzaSeatPolicy;
  taaMarbutaPolicy: TaaMarbutaPolicy;
  yaaPolicy: YaaNormalizationPolicy;
  daggerAlifPolicy: DaggerAlifPolicy;
  smallLettersPolicy: SmallLettersPolicy;
}

export interface GraphicVariantEntry {
  readonly graphicKey: string;
  readonly count: number;
  readonly firstOccurrenceId: number;
  readonly occurrenceIds: readonly number[];
  readonly rawFormSamples: readonly string[];
}

export interface RawFormCount {
  readonly rawText: string;
  readonly count: number;
}

export interface WordFrequencyRecord {
  readonly key: string;
  readonly level: FrequencyLevel;
  readonly riwayah: Riwayah;
  readonly policyId: string;
  readonly count: number;
  readonly graphicVariants: readonly GraphicVariantEntry[];
  readonly rawForms: readonly RawFormCount[];
  readonly occurrenceIds: readonly number[];
  readonly isMergedCollision: boolean;
  readonly mergeReasons: readonly string[];
}

export interface CollisionSampleLocation {
  readonly surah: number;
  readonly ayah: number;
  readonly wordIndex: number;
  readonly rawText: string;
}

export interface CollisionVariantDetail {
  readonly graphicKey: string;
  readonly count: number;
  readonly occurrenceIds: readonly number[];
  readonly sampleLocations: readonly CollisionSampleLocation[];
}

export interface CollisionGroup {
  readonly normalizedKey: string;
  readonly mergedCount: number;
  readonly variants: readonly CollisionVariantDetail[];
  readonly reasons: readonly string[];
}

export interface CollisionPreviewReport {
  readonly riwayah: Riwayah;
  readonly basePolicyId: string;
  readonly candidatePolicyId: string;
  readonly totalAffectedGroups: number;
  readonly totalMergedGraphicTypes: number;
  readonly totalAffectedOccurrences: number;
  readonly groups: readonly CollisionGroup[];
  readonly hasPotentialCollisions: boolean;
  readonly durationMs: number;
}

export interface RepositoryIntegrityReport {
  readonly isValid: boolean;
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly totalWordsExpected: number;
  readonly sumOfRecordCounts: number;
  readonly uniqueKeysCount: number;
  readonly duplicateOccurrenceIdsCount: number;
  readonly missingOccurrencesCount: number;
  readonly mismatchedRawTextCount: number;
  readonly errors: readonly string[];
}

export interface WordFrequencyRepository {
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly policy: OrthographicPolicyConfig | null;
  readonly registry: OccurrenceRegistry;
  readonly totalWords: number;
  readonly uniqueKeysCount: number;
  readonly recordsByKey: ReadonlyMap<string, WordFrequencyRecord>;
  readonly sortedByCountDesc: readonly WordFrequencyRecord[];
  readonly collisionGroups: readonly CollisionGroup[];
  readonly buildTimeMs: number;
}

export type BuiltInFrequencyRelationType = 'equal' | 'half' | 'double';

export type RatioDirection = 'multiply' | 'divide';

export type ExtendedRelationCriterion =
  | BuiltInFrequencyRelationType
  | 'ratio'
  | 'complement'
  | 'near'
  | 'cooccurrence'
  | 'compare';

export type FrequencyRelationType = BuiltInFrequencyRelationType | (string & {});

export interface FrequencyRelationDefinition {
  readonly type: FrequencyRelationType;
  readonly labelAr: string;
  readonly descriptionAr: string;
  readonly matches: (targetCount: number, candidateCount: number) => boolean;
}

export interface FrequencyRelationResult {
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly relationType: FrequencyRelationType;
  readonly targetRecord: WordFrequencyRecord;
  readonly expectedCount: number | null;
  readonly matches: readonly WordFrequencyRecord[];
}

export interface CountFrequencyRelationResult {
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly relationType: FrequencyRelationType;
  readonly targetCount: number;
  readonly expectedCount: number | null;
  readonly matches: readonly WordFrequencyRecord[];
}

export interface LexicalLemmaLookupResult {
  readonly status: 'unavailable';
  readonly lemma: null;
  readonly resolution: 'unmapped';
  readonly reason: string;
}

export interface LexicalLemmaProvider {
  readonly id: string;
  readonly status: 'disabled_requires_verified_lexicon';
  readonly reason: string;
  isAvailable(): false;
  getLemmaForOccurrence(occurrence: WordOccurrence): LexicalLemmaLookupResult;
}

export interface PolicyComparisonSummary {
  readonly riwayah: Riwayah;
  readonly policyAId: string;
  readonly policyBId: string;
  readonly uniqueKeysCountA: number;
  readonly uniqueKeysCountB: number;
  readonly collisionGroupsCountA: number;
  readonly collisionGroupsCountB: number;
  readonly totalWordsA: number;
  readonly totalWordsB: number;
  readonly keysOnlyInA: readonly string[];
  readonly keysOnlyInB: readonly string[];
}

export interface CorePerformanceMeasurement {
  readonly riwayah: Riwayah;
  readonly registryBuildMs: number;
  readonly graphicBuildMs: number;
  readonly orthographicDefaultBuildMs: number;
  readonly collisionPreviewMs: number;
  readonly orthographicRecomputeMs: number;
  readonly cacheHitLookupMs: number;
  readonly totalWords: number;
  readonly graphicUniqueTypes: number;
  readonly orthographicDefaultUniqueTypes: number;
}
