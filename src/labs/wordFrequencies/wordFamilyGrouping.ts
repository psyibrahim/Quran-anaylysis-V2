/**
 * محرك تجميع الصيغ المتصلة (اللواصق والضمائر / الاحتواء الجزئي) للمطابقة الترددية
 * - يعمل كطبقة قراءة وتحليل فوق المستودع النشط دون تعديل مفاتيح المستودع السطحية الأصلية
 * - يعتمد حصراً على تطبيع البحث الشامل النشط (البحث الإملائي أو رسم المصحف الحقيقي)
 * - يمنع أي إحصاء أو تصنيف معجمي غير سطحي منعاً باتاً
 */

import {
  areRasmBasesEquivalent,
  countUniquePhysicalSpans,
  decomposeRasmClusters,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  matchRasmClusters,
  MushafRasmRulesConfig,
  normalizeOrthographicText,
  OrthographicRulesConfig,
  parseSearchQuery,
  RASM_ALEF_CHARS,
  RASM_HAMZA_SEAT_CHARS,
  RASM_TAA_CHARS,
  RasmCluster,
  resolveMushafRasmRules,
  resolveOrthographicRules,
  SearchMode,
  serializeMushafRasmRulesSignature,
  serializeRulesSignature,
} from '../../search';
import {
  ComprehensivePhraseOccurrence,
  ComprehensiveSearchInput,
  ComprehensiveSearchPhraseEntry,
  ComprehensiveSearchResult,
  ComprehensiveSearchSpan,
  ComprehensiveSearchWordEntry,
  executeComprehensiveQuranSearch,
} from './comprehensiveSearch';
import {
  DEFAULT_RELATION_REGISTRY,
  FrequencyRelationRegistry,
} from './relationMatcher';
import { getOccurrencesForKey } from './repositoryBuilder';
import {
  ExtendedRelationCriterion,
  FrequencyLevel,
  FrequencyRelationType,
  RatioDirection,
  RawFormCount,
  Riwayah,
  WordFrequencyRecord,
  WordFrequencyRepository,
  WordOccurrence,
} from './types';

export type RelationGroupingMode = 'affixes' | 'partial';

export interface WordFamilyMemberForm {
  readonly key: string;
  readonly normalizedForm: string;
  readonly primaryRawForm: string;
  readonly count: number;
  readonly record: WordFrequencyRecord;
}

export interface WordFamilyGroup {
  readonly id: string;
  readonly displayKey: string;
  readonly baseStem: string;
  readonly primaryRecordKey: string;
  readonly totalCount: number;
  readonly forms: readonly WordFamilyMemberForm[];
}

export interface GroupedFrequencyRelationInput {
  readonly repository: WordFrequencyRepository;
  readonly targetCount: number;
  readonly relationType: FrequencyRelationType;
  readonly searchMode: SearchMode;
  readonly groupingMode: RelationGroupingMode;
  readonly orthographicRules?: Partial<OrthographicRulesConfig>;
  readonly mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  readonly excludedKeys?: ReadonlySet<string>;
  readonly registry?: FrequencyRelationRegistry;
}

export interface GroupedFrequencyRelationResult {
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly searchMode: SearchMode;
  readonly groupingMode: RelationGroupingMode;
  readonly relationType: FrequencyRelationType;
  readonly targetCount: number;
  readonly expectedCount: number | null;
  readonly matches: readonly WordFamilyGroup[];
}

// سوابق التعريف والنداء الموثوقة في الإملائي ورسم المصحف
const DEFINITE_OR_VOC_PROCLITICS = new Set<string>([
  'افبال', 'فبال', 'وبال', 'فكال', 'وكال',
  'وال', 'فال', 'بال', 'كال', 'ولل', 'فلل', 'ويا', 'فيا',
  'ال', 'لل', 'يا',
  // صيغ ألف الوصل في رسم المصحف الحقيقي (ٱلـ)
  'افبٱل', 'فبٱل', 'وبٱل', 'فكٱل', 'وكٱل',
  'وٱل', 'فٱل', 'بٱل', 'كٱل', 'ٱل',
]);

// السوابق العربية المتصلة المعتمدة (دون السوابق المفردة التي تلتبس بأوائل الأسماء مثل س/ت/ك/ا)
const ALL_PROCLITICS: readonly string[] = [
  'افبال', 'فبال', 'وبال', 'فكال', 'وكال',
  'أفبال',
  'افبٱل', 'فبٱل', 'وبٱل', 'فكٱل', 'وكٱل',
  'وال', 'فال', 'بال', 'كال', 'ولل', 'فلل', 'ويا', 'فيا',
  'وٱل', 'فٱل', 'بٱل', 'كٱل',
  'ال', 'ٱل', 'لل', 'يا', 'وب', 'ول', 'فب', 'فل',
  'و', 'ف', 'ب', 'ل',
].sort((a, b) => b.length - a.length);

const ALL_PROCLITIC_SET = new Set<string>(ALL_PROCLITICS);

// الضمائر المتصلة
const ENCLITICS: readonly string[] = [
  'هما', 'كما', 'هم', 'هن', 'كم', 'كن', 'ها', 'نا', 'ني', 'ه', 'ك', 'ي',
].sort((a, b) => b.length - a.length);

const ENCLITIC_SET = new Set<string>(ENCLITICS);

// كلمات وأدوات وظيفية لا تصلح كأساس لاشتقاق أسماء أخرى بالسوابق والضمائر
const FUNCTION_NON_STEMS = new Set<string>([
  'من', 'في', 'عن', 'ان', 'او', 'ام', 'بل', 'قد', 'لم', 'لن', 'لو', 'هل', 'ما', 'لا', 'اذ', 'كل', 'كم', 'كي', 'ال', 'ٱل', 'يا',
  'الا', 'إلا', 'الى', 'إلى', 'على', 'ولا', 'فلا', 'وان', 'فان', 'بان', 'لان', 'كان', 'لولا', 'اما', 'إما', 'انما', 'كانما', 'حتى', 'لدى',
  'لعل', 'ليت', 'لكن', 'هما', 'هم', 'هن', 'كم', 'كن', 'انهم', 'انكم', 'اننا', 'انه', 'انها', 'وانه', 'فانه',
  'ليس', 'منها', 'منهم', 'منكم', 'فيها', 'فيهم', 'عنهم', 'عنها', 'لهم', 'لكم', 'لنا', 'لها', 'بهم', 'بكم', 'بها', 'بنا',
  'عليهم', 'عليكم', 'علينا', 'عليه', 'عليها', 'اليهم', 'اليكم', 'الينا', 'اليه', 'اليها',
]);

const MIN_CANDIDATE_STEM_LENGTH = 3;

// صيغ الأسماء المعتمدة ذات التاء المفتوحة في الرسم العثماني (متوافقة مع OPEN_TAA_UTHMANI_BASES)
const VERIFIED_UTHMANI_OPEN_TAA_BASES = new Set<string>([
  'رحمت', 'نعمت', 'امرأت', 'امرات', 'سنت', 'لعنت', 'فطرت',
  'شجرت', 'قرت', 'جنت', 'معصيت', 'كلمت', 'ابنت', 'بقيت',
]);

const OPEN_TAA_ENCLITIC_QUERY_HEADS: readonly string[] = ['ه', 'ك', 'نا', 'ي'];

function isKnownUthmaniOpenTaaBase(stem: string): boolean {
  if (!stem || stem.length < MIN_CANDIDATE_STEM_LENGTH || !stem.endsWith('ت')) {
    return false;
  }
  if (VERIFIED_UTHMANI_OPEN_TAA_BASES.has(stem)) {
    return true;
  }
  const bareAlef = stem.replace(/[أإآٱ]/g, 'ا');
  return VERIFIED_UTHMANI_OPEN_TAA_BASES.has(bareAlef);
}

function hasStandaloneInNormSet(stem: string, normSet: ReadonlySet<string>): boolean {
  if (normSet.has(stem)) return true;
  for (const p of ALL_PROCLITICS) {
    if (normSet.has(`${p}${stem}`)) return true;
  }
  return false;
}

function hasEncliticInNormSet(stem: string, normSet: ReadonlySet<string>): boolean {
  for (const e of ENCLITICS) {
    if (e === 'ني') continue;
    if (normSet.has(`${stem}${e}`)) return true;
    for (const p of ALL_PROCLITICS) {
      if (normSet.has(`${p}${stem}${e}`)) return true;
    }
  }
  return false;
}

/**
 * التحقق من كون الساق السطحية المنتهية بتاء مفتوحة نظيراً عثمانياً معتمداً للتاء المربوطة:
 * 1) من الصيغ العثمانية المعتمدة في OPEN_TAA_UTHMANI_BASES، أو
 * 2) صيغة مضافة متصلة بضمير فقط (لا ترد مستقلة ككلمة مثل بيت/موت أو فعل مثل حسنت) ولها أصل بتاء مربوطة في المستودع.
 */
function isVerifiedOpenTaaCounterpart(
  tStemNorm: string,
  normSet: ReadonlySet<string>
): boolean {
  if (!tStemNorm || tStemNorm.length < MIN_CANDIDATE_STEM_LENGTH || !tStemNorm.endsWith('ت')) {
    return false;
  }
  if (FUNCTION_NON_STEMS.has(tStemNorm)) {
    return false;
  }
  if (isKnownUthmaniOpenTaaBase(tStemNorm)) {
    return true;
  }
  const marbutaNorm = `${tStemNorm.slice(0, -1)}ة`;
  if (FUNCTION_NON_STEMS.has(marbutaNorm)) {
    return false;
  }
  if (hasStandaloneInNormSet(tStemNorm, normSet)) {
    return false;
  }
  return hasStandaloneInNormSet(marbutaNorm, normSet) && hasEncliticInNormSet(tStemNorm, normSet);
}

interface NormalizedRepoItem {
  readonly record: WordFrequencyRecord;
  readonly norm: string;
}

const normRepoCache = new WeakMap<
  WordFrequencyRepository,
  Map<string, readonly NormalizedRepoItem[]>
>();

const normRepoSetCache = new WeakMap<
  WordFrequencyRepository,
  Map<string, ReadonlySet<string>>
>();

const familyGroupsCache = new WeakMap<
  WordFrequencyRepository,
  Map<string, readonly WordFamilyGroup[]>
>();

function buildNormSignature(
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): string {
  if (searchMode === 'mushaf_rasm') {
    return `rasm:${serializeMushafRasmRulesSignature(resolveMushafRasmRules(mushafRasmRules))}`;
  }
  const resolved = resolveOrthographicRules({ ...orthographicRules, matchScope: 'partial' });
  return `ortho:${serializeRulesSignature(resolved)}`;
}

export function normalizeWordForSearchMode(
  rawText: string,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): string {
  if (!rawText) return '';
  if (searchMode === 'orthographic') {
    const resolved = resolveOrthographicRules(orthographicRules);
    return normalizeOrthographicText(rawText, resolved).text;
  }

  const resolvedRasm = resolveMushafRasmRules(mushafRasmRules);
  const clusters = decomposeRasmClusters(rawText);
  let out = '';
  for (const c of clusters) {
    if (c.isSpace) {
      out += ' ';
      continue;
    }
    const ch = c.rasmBase;
    if (resolvedRasm.unifyAlef && RASM_ALEF_CHARS.has(ch)) {
      out += 'ا';
    } else if (resolvedRasm.unifyAlifMaqsuraWithAlef && (ch === 'ى' || ch === 'ا')) {
      out += 'ا';
    } else if (resolvedRasm.unifyHamzaSeats && RASM_HAMZA_SEAT_CHARS.has(ch)) {
      out += 'ء';
    } else if (resolvedRasm.unifyTaaMaftuhaAndMarbuta && RASM_TAA_CHARS.has(ch)) {
      out += 'ة';
    } else {
      out += ch;
    }
  }
  return out;
}

function getNormalizedRepositoryItems(
  repository: WordFrequencyRepository,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): readonly NormalizedRepoItem[] {
  const sig = buildNormSignature(searchMode, orthographicRules, mushafRasmRules);
  let perRepo = normRepoCache.get(repository);
  if (!perRepo) {
    perRepo = new Map();
    normRepoCache.set(repository, perRepo);
  }
  const hit = perRepo.get(sig);
  if (hit) return hit;

  const resolvedOrtho =
    searchMode === 'orthographic'
      ? resolveOrthographicRules({ ...orthographicRules, matchScope: 'partial' })
      : DEFAULT_ORTHOGRAPHIC_RULES;
  const resolvedRasm =
    searchMode === 'mushaf_rasm'
      ? resolveMushafRasmRules(mushafRasmRules)
      : DEFAULT_MUSHAF_RASM_RULES;

  const items: NormalizedRepoItem[] = new Array(repository.sortedByCountDesc.length);
  for (let i = 0; i < repository.sortedByCountDesc.length; i++) {
    const rec = repository.sortedByCountDesc[i];
    const sampleRaw = rec.rawForms[0]?.rawText ?? rec.key;
    const norm =
      searchMode === 'orthographic'
        ? normalizeOrthographicText(sampleRaw, resolvedOrtho).text
        : normalizeWordForSearchMode(sampleRaw, 'mushaf_rasm', undefined, resolvedRasm);
    items[i] = { record: rec, norm: norm || rec.key };
  }

  if (perRepo.size >= 8) {
    const oldest = perRepo.keys().next().value;
    if (oldest) perRepo.delete(oldest);
  }
  perRepo.set(sig, items);
  return items;
}

function getNormalizedRepositoryNormSet(
  repository: WordFrequencyRepository,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): ReadonlySet<string> {
  const sig = buildNormSignature(searchMode, orthographicRules, mushafRasmRules);
  let perRepo = normRepoSetCache.get(repository);
  if (!perRepo) {
    perRepo = new Map();
    normRepoSetCache.set(repository, perRepo);
  }
  const hit = perRepo.get(sig);
  if (hit) return hit;

  const items = getNormalizedRepositoryItems(
    repository,
    searchMode,
    orthographicRules,
    mushafRasmRules
  );
  const set = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    set.add(items[i].norm);
  }
  if (perRepo.size >= 8) {
    const oldest = perRepo.keys().next().value;
    if (oldest) perRepo.delete(oldest);
  }
  perRepo.set(sig, set);
  return set;
}

function isValidAffixPairForOrthographicStem(
  wordNorm: string,
  stemNorm: string,
  allowVerifiedTaaToMarbuta = false,
  endsAtWordBoundary = false
): boolean {
  if (!wordNorm || !stemNorm) return false;
  if (wordNorm === stemNorm) return true;

  // حالة القسم الخاصة بلفظ الجلالة «تالله / وتالله / فتالله»
  if (
    (stemNorm === 'الله' || stemNorm === 'ٱلله') &&
    (wordNorm === `ت${stemNorm}` || wordNorm === `وت${stemNorm}` || wordNorm === `فت${stemNorm}`)
  ) {
    return true;
  }

  const candidateStems = new Set<string>([stemNorm]);
  const marbutaToOpenTaa = stemNorm.endsWith('ة') ? `${stemNorm.slice(0, -1)}ت` : null;
  const openTaaToMarbuta =
    allowVerifiedTaaToMarbuta && stemNorm.endsWith('ت') ? `${stemNorm.slice(0, -1)}ة` : null;
  const alifMaqsuraToAlef = stemNorm.endsWith('ى') ? `${stemNorm.slice(0, -1)}ا` : null;

  if (marbutaToOpenTaa) candidateStems.add(marbutaToOpenTaa);
  if (openTaaToMarbuta) candidateStems.add(openTaaToMarbuta);
  if (alifMaqsuraToAlef) candidateStems.add(alifMaqsuraToAlef);

  for (const sForm of candidateStems) {
    const isMarbutaFromOpenTaa = openTaaToMarbuta !== null && sForm === openTaaToMarbuta;
    const isOpenTaaFromMarbuta = marbutaToOpenTaa !== null && sForm === marbutaToOpenTaa;
    const isKnownOpenTaaTransform =
      isOpenTaaFromMarbuta && isKnownUthmaniOpenTaaBase(sForm);
    const isEncliticOnlyTransform =
      (isOpenTaaFromMarbuta && !isKnownOpenTaaTransform) ||
      (alifMaqsuraToAlef !== null && sForm === alifMaqsuraToAlef);

    let searchIdx = 0;
    while (searchIdx <= wordNorm.length - sForm.length) {
      const idx = wordNorm.indexOf(sForm, searchIdx);
      if (idx === -1) break;

      const prefix = wordNorm.slice(0, idx);
      const suffix = wordNorm.slice(idx + sForm.length);

      const prefixOk = prefix === '' || ALL_PROCLITIC_SET.has(prefix);
      const suffixOk = endsAtWordBoundary
        ? suffix === '' && !isEncliticOnlyTransform
        : isMarbutaFromOpenTaa
          ? suffix === ''
          : isKnownOpenTaaTransform
            ? suffix === '' || (suffix !== 'ني' && ENCLITIC_SET.has(suffix))
            : isEncliticOnlyTransform
              ? suffix.length > 0 && suffix !== 'ني' && ENCLITIC_SET.has(suffix)
              : suffix === '' || ENCLITIC_SET.has(suffix);

      if (prefixOk && suffixOk) {
        return true;
      }
      searchIdx = idx + 1;
    }
  }

  return false;
}

function isValidAffixForMushafRasmEntry(
  rawSurface: string,
  term: string,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>,
  allowVerifiedTaaToMarbuta = false,
  endsAtWordBoundary = false
): boolean {
  const tClusters = decomposeRasmClusters(rawSurface);
  const qClusters = decomposeRasmClusters(term);
  if (tClusters.length === 0 || qClusters.length === 0) return false;

  const resolved = resolveMushafRasmRules(mushafRasmRules);
  const qLen = qClusters.length;
  const tLen = tClusters.length;

  // التحقق من موضع التطابق مع سماح سوابق النداء بألف خنجرية (يٰـ...) أو السوابق المعتمدة
  const checkSpanAt = (startIdx: number, endIdx: number): boolean => {
    const prefixClusters = tClusters.slice(0, startIdx);
    const suffixClusters = tClusters.slice(endIdx);

    const prefixBase = prefixClusters.map(c => c.rasmBase).join('');
    const suffixBase = suffixClusters.map(c => c.rasmBase).join('');

    const isVocativeDaggerYa =
      prefixClusters.length === 1 &&
      prefixClusters[0].rasmBase === 'ي' &&
      prefixClusters[0].hasDaggerAlif;
    const isConjunctionVocativeDaggerYa =
      prefixClusters.length === 2 &&
      (prefixClusters[0].rasmBase === 'و' || prefixClusters[0].rasmBase === 'ف') &&
      prefixClusters[1].rasmBase === 'ي' &&
      prefixClusters[1].hasDaggerAlif;

    const prefixOk =
      prefixBase === '' ||
      ALL_PROCLITIC_SET.has(prefixBase) ||
      isVocativeDaggerYa ||
      isConjunctionVocativeDaggerYa ||
      ((term === 'الله' || term === 'ٱلله') &&
        (prefixBase === 'ت' || prefixBase === 'وت' || prefixBase === 'فت'));

    const suffixOk = endsAtWordBoundary
      ? suffixBase === ''
      : suffixBase === '' || ENCLITIC_SET.has(suffixBase);
    return prefixOk && suffixOk;
  };

  if (tLen >= qLen) {
    for (let i = 0; i <= tLen - qLen; i++) {
      let ok = true;
      for (let k = 0; k < qLen; k++) {
        const qc = qClusters[k];
        const tc = tClusters[i + k];
        if (qc.isSpace !== tc.isSpace) {
          ok = false;
          break;
        }
        if (qc.isSpace) continue;
        if (!areRasmBasesEquivalent(qc.rasmBase, tc.rasmBase, resolved)) {
          ok = false;
          break;
        }
        if (qc.hasDaggerAlif && !tc.hasDaggerAlif) {
          ok = false;
          break;
        }
      }
      if (ok && checkSpanAt(i, i + qLen)) {
        return true;
      }
    }
  }

  // fallback عبر matchRasmClusters في حال وجود أي تفاصيل إضافية
  const directSpans = matchRasmClusters(tClusters, qClusters, resolved);
  if (directSpans.length > 0 && tLen === qLen) return true;

  // السماح بتوافق ة -> ت في حالات الرسم العثماني المعتمدة (بضمير متصل، ومجردة للحالات المعتمدة مثل رحمت/ورحمت)
  if (term.endsWith('ة')) {
    const tVariant = `${term.slice(0, -1)}ت`;
    const tVariantNorm = normalizeWordForSearchMode(tVariant, 'mushaf_rasm', undefined, resolved);
    const allowStandaloneOpenTaa = isKnownUthmaniOpenTaaBase(tVariantNorm);
    const tVarClusters: RasmCluster[] = decomposeRasmClusters(tVariant);
    if (tLen >= tVarClusters.length) {
      for (let i = 0; i <= tLen - tVarClusters.length; i++) {
        let ok = true;
        for (let k = 0; k < tVarClusters.length; k++) {
          if (!areRasmBasesEquivalent(tVarClusters[k].rasmBase, tClusters[i + k].rasmBase, resolved)) {
            ok = false;
            break;
          }
          if (tVarClusters[k].hasDaggerAlif && !tClusters[i + k].hasDaggerAlif) {
            ok = false;
            break;
          }
        }
        if (ok) {
          const suffixBase = tClusters
            .slice(i + tVarClusters.length)
            .map(c => c.rasmBase)
            .join('');
          const prefixBase = tClusters
            .slice(0, i)
            .map(c => c.rasmBase)
            .join('');
          const prefixOk = prefixBase === '' || ALL_PROCLITIC_SET.has(prefixBase);
          const suffixOk = endsAtWordBoundary
            ? allowStandaloneOpenTaa && suffixBase === ''
            : allowStandaloneOpenTaa
              ? suffixBase === '' || (suffixBase !== 'ني' && ENCLITIC_SET.has(suffixBase))
              : suffixBase.length > 0 && suffixBase !== 'ني' && ENCLITIC_SET.has(suffixBase);
          if (prefixOk && suffixOk) {
            return true;
          }
        }
      }
    }
  }

  // السماح بالاتجاه العكسي ت -> ة لحالات الرسم العثماني المعتمدة فقط
  if (allowVerifiedTaaToMarbuta && term.endsWith('ت')) {
    const marbutaVariant = `${term.slice(0, -1)}ة`;
    const mVarClusters: RasmCluster[] = decomposeRasmClusters(marbutaVariant);
    if (tLen >= mVarClusters.length) {
      for (let i = 0; i <= tLen - mVarClusters.length; i++) {
        let ok = true;
        for (let k = 0; k < mVarClusters.length; k++) {
          if (!areRasmBasesEquivalent(mVarClusters[k].rasmBase, tClusters[i + k].rasmBase, resolved)) {
            ok = false;
            break;
          }
          if (mVarClusters[k].hasDaggerAlif && !tClusters[i + k].hasDaggerAlif) {
            ok = false;
            break;
          }
        }
        if (ok) {
          const suffixBase = tClusters
            .slice(i + mVarClusters.length)
            .map(c => c.rasmBase)
            .join('');
          const prefixBase = tClusters
            .slice(0, i)
            .map(c => c.rasmBase)
            .join('');
          if ((prefixBase === '' || ALL_PROCLITIC_SET.has(prefixBase)) && suffixBase === '') {
            return true;
          }
        }
      }
    }
  }

  return false;
}

function buildEntryNormSetFallback(
  entries: readonly ComprehensiveSearchWordEntry[],
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): ReadonlySet<string> {
  const set = new Set<string>();
  for (const entry of entries) {
    const samples = entry.matchedRawForms.length
      ? entry.matchedRawForms.map(rf => rf.rawText)
      : [entry.primaryOriginalForm];
    for (const sample of samples) {
      const norm = normalizeWordForSearchMode(sample, searchMode, orthographicRules, mushafRasmRules);
      if (norm) set.add(norm);
    }
  }
  return set;
}

/**
 * ترشيح نتائج البحث القرآني الشامل حسب منهجية التجميع النشطة:
 * - في وضع 'partial': يحتفظ بجميع النتائج المطابقة جزئياً كما هي
 * - في وضع 'affixes': يُبقي فقط الصيغ المرتبطة بالكلمة عبر السوابق والضمائر المتصلة دون وسط كلمات أخرى
 */
export function filterComprehensiveEntriesByGroupingMode(
  entries: readonly ComprehensiveSearchWordEntry[],
  query: string,
  groupingMode: RelationGroupingMode,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>,
  repository?: WordFrequencyRepository
): readonly ComprehensiveSearchWordEntry[] {
  if (entries.length === 0) {
    return entries;
  }

  const parsed = parseSearchQuery(query, { mode: searchMode });
  if (parsed.kind === 'empty' || parsed.kind === 'invalid' || parsed.kind === 'phrase') {
    return entries;
  }

  const rawTermSpecs =
    parsed.parsedTerms && parsed.parsedTerms.length > 0
      ? parsed.parsedTerms
      : parsed.terms.map(term => ({
          raw: term,
          term,
          isTrailingSpaceTerminated: false,
          boundaryMode: 'none' as const,
        }));

  const singleTermSpecs = rawTermSpecs.filter(spec => !spec.term.includes(' '));
  if (singleTermSpecs.length === 0) {
    return entries;
  }

  const hasAnyTrailingBoundary = singleTermSpecs.some(
    spec => spec.boundaryMode === 'ends_at_word_boundary'
  );

  if (searchMode === 'mushaf_rasm') {
    const resolvedRasm = resolveMushafRasmRules(mushafRasmRules);
    if (groupingMode === 'partial' && resolvedRasm.matchScope !== 'whole_word') {
      if (!hasAnyTrailingBoundary) return entries;
      const engine = getSharedSearchEngine();
      return entries.filter(entry => {
        const samples = entry.matchedRawForms.length
          ? entry.matchedRawForms.map(rf => rf.rawText)
          : [entry.primaryOriginalForm];
        return samples.some(sample =>
          singleTermSpecs.some(spec =>
            engine.isTextMatch(
              sample,
              spec.boundaryMode === 'ends_at_word_boundary' ? `${spec.term} ` : spec.term,
              {
                mode: 'mushaf_rasm',
                mushafRasmRules: resolvedRasm,
                dotlessSearch: false,
              }
            )
          )
        );
      });
    }
    const normSet = repository
      ? getNormalizedRepositoryNormSet(repository, 'mushaf_rasm', undefined, mushafRasmRules)
      : buildEntryNormSetFallback(entries, 'mushaf_rasm', undefined, mushafRasmRules);
    const termVerification = singleTermSpecs.map(spec => {
      const tNorm = normalizeWordForSearchMode(spec.term, 'mushaf_rasm', undefined, mushafRasmRules);
      return {
        term: spec.term,
        endsAtWordBoundary: spec.boundaryMode === 'ends_at_word_boundary',
        allowTaaToMarbuta: tNorm.endsWith('ت') && isVerifiedOpenTaaCounterpart(tNorm, normSet),
      };
    });
    return entries.filter(entry =>
      termVerification.some(({ term, endsAtWordBoundary, allowTaaToMarbuta }) => {
        const samples = entry.matchedRawForms.length
          ? entry.matchedRawForms.map(rf => rf.rawText)
          : [entry.primaryOriginalForm];
        return samples.some(sample =>
          isValidAffixForMushafRasmEntry(
            sample,
            term,
            mushafRasmRules,
            allowTaaToMarbuta,
            endsAtWordBoundary
          )
        );
      })
    );
  }

  const resolvedOrtho = resolveOrthographicRules(orthographicRules);
  if (groupingMode === 'partial' && resolvedOrtho.matchScope !== 'whole_word') {
    if (!hasAnyTrailingBoundary) return entries;
    const engine = getSharedSearchEngine();
    return entries.filter(entry => {
      const samples = entry.matchedRawForms.length
        ? entry.matchedRawForms.map(rf => rf.rawText)
        : [entry.primaryOriginalForm];
      return samples.some(sample =>
        singleTermSpecs.some(spec =>
          engine.isTextMatch(
            sample,
            spec.boundaryMode === 'ends_at_word_boundary' ? `${spec.term} ` : spec.term,
            {
              mode: 'orthographic',
              orthographicRules: resolvedOrtho,
              dotlessSearch: false,
            }
          )
        )
      );
    });
  }

  const normTerms = singleTermSpecs
    .map(spec => ({
      termNorm: normalizeOrthographicText(spec.term, resolvedOrtho).text,
      endsAtWordBoundary: spec.boundaryMode === 'ends_at_word_boundary',
    }))
    .filter(spec => Boolean(spec.termNorm));

  if (normTerms.length === 0) return entries;

  if (resolvedOrtho.matchScope === 'whole_word') {
    return entries.filter(entry => {
      const samples = entry.matchedRawForms.length
        ? entry.matchedRawForms.map(rf => rf.rawText)
        : [entry.primaryOriginalForm];
      return samples.some(sample => {
        const sampleNorm = normalizeOrthographicText(sample, resolvedOrtho).text;
        return normTerms.some(({ termNorm }) => sampleNorm === termNorm);
      });
    });
  }

  const normSet = repository
    ? getNormalizedRepositoryNormSet(repository, 'orthographic', resolvedOrtho)
    : buildEntryNormSetFallback(entries, 'orthographic', resolvedOrtho);
  const verifiedTerms = normTerms.map(({ termNorm, endsAtWordBoundary }) => ({
    termNorm,
    endsAtWordBoundary,
    allowTaaToMarbuta: termNorm.endsWith('ت') && isVerifiedOpenTaaCounterpart(termNorm, normSet),
  }));

  return entries.filter(entry => {
    const samples = entry.matchedRawForms.length
      ? entry.matchedRawForms.map(rf => rf.rawText)
      : [entry.primaryOriginalForm];
    return samples.some(sample => {
      const sampleNorm = normalizeOrthographicText(sample, resolvedOrtho).text;
      return verifiedTerms.some(({ termNorm, endsAtWordBoundary, allowTaaToMarbuta }) =>
        isValidAffixPairForOrthographicStem(
          sampleNorm,
          termNorm,
          allowTaaToMarbuta,
          endsAtWordBoundary
        )
      );
    });
  });
}

function mergeComprehensiveSearchEntries(
  primary: readonly ComprehensiveSearchWordEntry[],
  extra: readonly ComprehensiveSearchWordEntry[]
): ComprehensiveSearchWordEntry[] {
  if (extra.length === 0) return [...primary];
  const map = new Map<string, ComprehensiveSearchWordEntry>();
  for (const e of primary) {
    map.set(e.key, e);
  }
  for (const e of extra) {
    if (!map.has(e.key)) {
      map.set(e.key, e);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      b.repositoryTotalCount - a.repositoryTotalCount ||
      a.key.localeCompare(b.key)
  );
}

export interface ScopedQueryItemResult {
  readonly termIndex: number;
  readonly term: string;
  readonly kind: 'single_word' | 'phrase';
  readonly scopedWordEntries: readonly ComprehensiveSearchWordEntry[];
  readonly scopedPhraseEntry: ComprehensiveSearchPhraseEntry | null;
  readonly scopedSpans: readonly ComprehensiveSearchSpan[];
  readonly matchesCount: number;
  readonly uniqueAyahsCount: number;
}

/**
 * تنفيذ البحث الشامل مع مراعاة فصل '/' لكل عنصر على حدة وبقاء العبارات المتتابعة متماسكة،
 * وتطبيق صيغ اللواصق والضمائر (بما فيها ة -> ت) على الكلمات المفردة فقط دون المساس بالعبارات.
 */
export function executeGroupedComprehensiveSearch(
  input: ComprehensiveSearchInput & { readonly groupingMode: RelationGroupingMode }
): {
  readonly baseResult: ComprehensiveSearchResult;
  readonly scopedEntries: readonly ComprehensiveSearchWordEntry[];
  readonly scopedPhraseEntries: readonly ComprehensiveSearchPhraseEntry[];
  readonly scopedQueryItems: readonly ScopedQueryItemResult[];
} {
  const { groupingMode, ...searchInput } = input;
  const effectiveOrthoRules = searchInput.orthographicRules;
  const resolvedOrtho = resolveOrthographicRules(effectiveOrthoRules);
  const resolvedRasm = resolveMushafRasmRules(searchInput.mushafRasmRules);

  const baseResult = executeComprehensiveQuranSearch({
    ...searchInput,
    orthographicRules: effectiveOrthoRules,
  });

  const isWholeWordScope =
    searchInput.searchMode === 'orthographic'
      ? resolvedOrtho.matchScope === 'whole_word'
      : resolvedRasm.matchScope === 'whole_word';

  if (
    baseResult.parsedQuery.kind === 'empty' ||
    baseResult.parsedQuery.kind === 'invalid'
  ) {
    return {
      baseResult,
      scopedEntries: [],
      scopedPhraseEntries: [],
      scopedQueryItems: [],
    };
  }

  const shouldApplyGroupingFilter = !isWholeWordScope && groupingMode !== 'partial';
  const scopedQueryItems: ScopedQueryItemResult[] = [];
  const scopedPhraseEntries: ComprehensiveSearchPhraseEntry[] = [];
  let combinedEntries: ComprehensiveSearchWordEntry[] = [];

  for (const item of baseResult.queryItems) {
    if (item.kind === 'phrase') {
      if (item.phraseEntry) {
        scopedPhraseEntries.push(item.phraseEntry);
      }
      scopedQueryItems.push({
        termIndex: item.termIndex,
        term: item.term,
        kind: 'phrase',
        scopedWordEntries: [],
        scopedPhraseEntry: item.phraseEntry,
        scopedSpans: item.spans,
        matchesCount: item.matchesCount,
        uniqueAyahsCount: item.uniqueAyahsCount,
      });
      continue;
    }

    let itemEntries: ComprehensiveSearchWordEntry[] = [...item.wordEntries];
    const trimmedTerm = item.term.trim();
    const itemBoundaryMode =
      baseResult.parsedQuery.parsedTerms?.[item.termIndex]?.boundaryMode ??
      baseResult.parsedQuery.termBoundaryModes?.[item.termIndex] ??
      baseResult.parsedQuery.boundaryMode ??
      (baseResult.parsedQuery.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');
    const shouldExpandItemAffixes =
      shouldApplyGroupingFilter && itemBoundaryMode !== 'ends_at_word_boundary';

    if (shouldExpandItemAffixes && trimmedTerm.length >= MIN_CANDIDATE_STEM_LENGTH) {
      const termNorm = normalizeWordForSearchMode(
        trimmedTerm,
        searchInput.searchMode,
        effectiveOrthoRules,
        searchInput.mushafRasmRules
      );
      const repoNormSet = getNormalizedRepositoryNormSet(
        searchInput.repository,
        searchInput.searchMode,
        effectiveOrthoRules,
        searchInput.mushafRasmRules
      );

      if ((trimmedTerm.endsWith('ة') || termNorm.endsWith('ة')) && termNorm.length >= MIN_CANDIDATE_STEM_LENGTH) {
        const tNorm = `${termNorm.slice(0, -1)}ت`;
        const tQuery = trimmedTerm.endsWith('ة')
          ? `${trimmedTerm.slice(0, -1)}ت`
          : `${termNorm.slice(0, -1)}ت`;

        const standaloneExists =
          hasStandaloneInNormSet(termNorm, repoNormSet) ||
          itemEntries.some(e => {
            const sample = e.matchedRawForms[0]?.rawText ?? e.primaryOriginalForm;
            const sampleNorm = normalizeWordForSearchMode(
              sample,
              searchInput.searchMode,
              effectiveOrthoRules,
              searchInput.mushafRasmRules
            );
            return sampleNorm === termNorm;
          });

        if (standaloneExists && isVerifiedOpenTaaCounterpart(tNorm, repoNormSet)) {
          const isSwallowedToMarbutaInOrtho =
            searchInput.searchMode === 'orthographic' &&
            normalizeWordForSearchMode(tQuery, 'orthographic', effectiveOrthoRules) === termNorm;

          if (isSwallowedToMarbutaInOrtho) {
            const extraQueries: string[] = [];
            for (const head of OPEN_TAA_ENCLITIC_QUERY_HEADS) {
              const matchingEnclitics = ENCLITICS.filter(e => e !== 'ني' && e.startsWith(head));
              const existsInRepo = matchingEnclitics.some(
                e =>
                  repoNormSet.has(`${tNorm}${e}`) ||
                  ALL_PROCLITICS.some(p => repoNormSet.has(`${p}${tNorm}${e}`))
              );
              if (existsInRepo) {
                extraQueries.push(`${tQuery}${head}`);
              }
            }
            for (const p of ALL_PROCLITICS) {
              const candNorm = `${p}${tNorm}`;
              if (
                repoNormSet.has(candNorm) &&
                normalizeWordForSearchMode(candNorm, 'orthographic', effectiveOrthoRules) === candNorm
              ) {
                extraQueries.push(candNorm);
              }
            }
            if (extraQueries.length > 0) {
              const extraRes = executeComprehensiveQuranSearch({
                ...searchInput,
                query: extraQueries.join('/'),
                orthographicRules: effectiveOrthoRules,
              });
              itemEntries = mergeComprehensiveSearchEntries(itemEntries, extraRes.entries);
            }
          } else {
            const extraRes = executeComprehensiveQuranSearch({
              ...searchInput,
              query: tQuery,
              orthographicRules: effectiveOrthoRules,
            });
            itemEntries = mergeComprehensiveSearchEntries(itemEntries, extraRes.entries);
          }
        }
      } else if (
        termNorm.endsWith('ت') &&
        termNorm.length >= MIN_CANDIDATE_STEM_LENGTH &&
        isVerifiedOpenTaaCounterpart(termNorm, repoNormSet)
      ) {
        const marbutaQuery = trimmedTerm.endsWith('ت')
          ? `${trimmedTerm.slice(0, -1)}ة`
          : `${termNorm.slice(0, -1)}ة`;
        const extraRes = executeComprehensiveQuranSearch({
          ...searchInput,
          query: marbutaQuery,
          orthographicRules: effectiveOrthoRules,
        });
        itemEntries = mergeComprehensiveSearchEntries(itemEntries, extraRes.entries);
      }
    }

    const filteredItemEntries = shouldApplyGroupingFilter
      ? filterComprehensiveEntriesByGroupingMode(
          itemEntries,
          itemBoundaryMode === 'ends_at_word_boundary' ? `${item.term} ` : item.term,
          groupingMode,
          searchInput.searchMode,
          effectiveOrthoRules,
          searchInput.mushafRasmRules,
          searchInput.repository
        )
      : itemEntries;

    combinedEntries = mergeComprehensiveSearchEntries(combinedEntries, filteredItemEntries);

    const itemOccIds = new Set<number>();
    const itemAyahs = new Set<string>();
    const itemSpans: ComprehensiveSearchSpan[] = [];
    const seenOccSpans = new Set<number>();

    for (const entry of filteredItemEntries) {
      for (const occ of entry.matchedOccurrences) {
        itemOccIds.add(occ.id);
        itemAyahs.add(`${occ.surah}:${occ.ayah}`);
      }
      if (entry.matchedSpans) {
        for (const sp of entry.matchedSpans) {
          if (sp.occurrenceId !== undefined && seenOccSpans.has(sp.occurrenceId)) continue;
          if (sp.occurrenceId !== undefined) seenOccSpans.add(sp.occurrenceId);
          itemSpans.push(sp);
        }
      }
    }

    scopedQueryItems.push({
      termIndex: item.termIndex,
      term: item.term,
      kind: 'single_word',
      scopedWordEntries: filteredItemEntries,
      scopedPhraseEntry: null,
      scopedSpans: itemSpans,
      matchesCount: itemOccIds.size,
      uniqueAyahsCount: itemAyahs.size,
    });
  }

  return {
    baseResult,
    scopedEntries: combinedEntries,
    scopedPhraseEntries,
    scopedQueryItems,
  };
}

function buildAffixFamilyGroups(
  items: readonly NormalizedRepoItem[]
): readonly WordFamilyGroup[] {
  const exactNormSet = new Set<string>();
  const validBaseStems = new Set<string>();

  for (const item of items) {
    exactNormSet.add(item.norm);
    if (
      item.norm.length >= MIN_CANDIDATE_STEM_LENGTH &&
      !FUNCTION_NON_STEMS.has(item.norm)
    ) {
      validBaseStems.add(item.norm);
    }
  }

  for (const item of items) {
    for (const p of DEFINITE_OR_VOC_PROCLITICS) {
      if (!item.norm.startsWith(p)) continue;
      const stem = item.norm.slice(p.length);
      if (stem.length >= MIN_CANDIDATE_STEM_LENGTH && !FUNCTION_NON_STEMS.has(stem)) {
        validBaseStems.add(stem);
      }
    }
  }

  const extractCandidateStems = (w: string): string[] => {
    const stems = new Set<string>([w]);
    for (const p of ['', ...ALL_PROCLITICS]) {
      if (p && !w.startsWith(p)) continue;
      const rem = w.slice(p.length);
      if (rem.length < MIN_CANDIDATE_STEM_LENGTH) continue;
      if (validBaseStems.has(rem)) {
        stems.add(rem);
      }
      // توحيد التاء المفتوحة المستقلة في حالات الرسم العثماني المعتمدة (مثل: رحمت، ورحمت -> رحمة)
      if (isKnownUthmaniOpenTaaBase(rem)) {
        const taaBase = `${rem.slice(0, -1)}ة`;
        if (exactNormSet.has(taaBase) && !FUNCTION_NON_STEMS.has(taaBase)) {
          stems.add(taaBase);
        }
      }

      for (const e of ENCLITICS) {
        if (!rem.endsWith(e)) continue;
        const base = rem.slice(0, rem.length - e.length);
        if (base.length < MIN_CANDIDATE_STEM_LENGTH) continue;
        if (validBaseStems.has(base)) {
          stems.add(base);
        }
        // تحويل التاء المفتوحة المتصلة بضمير إلى تاء مربوطة (مثل: رحمته -> رحمة، وملائكته -> ملائكة)
        if (base.endsWith('ت') && e !== 'ني') {
          const taaBase = `${base.slice(0, -1)}ة`;
          if (exactNormSet.has(taaBase) && !FUNCTION_NON_STEMS.has(taaBase)) {
            stems.add(taaBase);
          }
        }
        // تحويل الألف الممدودة قبل الضمير إلى ألف مقصورة (مثل: هداهم -> هدى)
        if (base.endsWith('ا') && e !== 'ني') {
          const maqsuraBase = `${base.slice(0, -1)}ى`;
          if (exactNormSet.has(maqsuraBase) && !FUNCTION_NON_STEMS.has(maqsuraBase)) {
            stems.add(maqsuraBase);
          }
        }
      }
    }
    return Array.from(stems);
  };

  const famBuckets = new Map<string, NormalizedRepoItem[]>();
  for (const item of items) {
    const stems = extractCandidateStems(item.norm);
    stems.sort(
      (a, b) =>
        a.length - b.length ||
        (exactNormSet.has(b) ? 1 : 0) - (exactNormSet.has(a) ? 1 : 0) ||
        a.localeCompare(b)
    );
    const canonicalStem = stems[0];
    let bucket = famBuckets.get(canonicalStem);
    if (!bucket) {
      bucket = [];
      famBuckets.set(canonicalStem, bucket);
    }
    bucket.push(item);
  }

  const groups: WordFamilyGroup[] = [];
  for (const [baseStem, bucket] of famBuckets.entries()) {
    bucket.sort((a, b) => b.record.count - a.record.count || a.record.key.localeCompare(b.record.key));
    const totalCount = bucket.reduce((sum, m) => sum + m.record.count, 0);
    const primaryItem = bucket[0];
    const stemMatchMember = bucket.find(m => m.norm === baseStem);

    const displayKey = stemMatchMember
      ? stemMatchMember.record.key
      : bucket.length === 1
        ? primaryItem.record.key
        : baseStem;

    groups.push({
      id: `affixes:${baseStem}:${primaryItem.record.key}`,
      displayKey,
      baseStem,
      primaryRecordKey: primaryItem.record.key,
      totalCount,
      forms: bucket.map(m => ({
        key: m.record.key,
        normalizedForm: m.norm,
        primaryRawForm: m.record.rawForms[0]?.rawText ?? m.record.key,
        count: m.record.count,
        record: m.record,
      })),
    });
  }

  groups.sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.forms.length - a.forms.length ||
      a.displayKey.localeCompare(b.displayKey)
  );

  return groups;
}

function buildPartialFamilyGroups(
  items: readonly NormalizedRepoItem[]
): readonly WordFamilyGroup[] {
  const exactNormSet = new Set<string>();
  const candidateBases = new Set<string>();

  for (const item of items) {
    exactNormSet.add(item.norm);
    if (item.norm.length >= MIN_CANDIDATE_STEM_LENGTH) {
      candidateBases.add(item.norm);
    }
    for (const p of DEFINITE_OR_VOC_PROCLITICS) {
      if (!item.norm.startsWith(p)) continue;
      const stem = item.norm.slice(p.length);
      if (stem.length >= MIN_CANDIDATE_STEM_LENGTH) {
        candidateBases.add(stem);
      }
    }
  }

  const partialMap = new Map<string, Set<number>>();
  for (let idx = 0; idx < items.length; idx++) {
    const w = items[idx].norm;
    if (w.length < MIN_CANDIDATE_STEM_LENGTH) continue;
    const maxLen = Math.min(w.length, 18);
    for (let i = 0; i < w.length; i++) {
      for (let len = MIN_CANDIDATE_STEM_LENGTH; len <= w.length - i && len <= maxLen; len++) {
        const sub = w.slice(i, i + len);
        if (candidateBases.has(sub)) {
          let set = partialMap.get(sub);
          if (!set) {
            set = new Set<number>();
            partialMap.set(sub, set);
          }
          set.add(idx);
        }
      }
    }
  }

  // إزالة التكرار عند تطابق مجموعة المفاتيح نفسها لأكثر من ساق
  const seenSignatures = new Map<string, { base: string; indices: number[] }>();
  for (const [base, idxSet] of partialMap.entries()) {
    const sortedIndices = Array.from(idxSet).sort((a, b) => a - b);
    const sig = sortedIndices.join(',');
    const existing = seenSignatures.get(sig);
    if (!existing) {
      seenSignatures.set(sig, { base, indices: sortedIndices });
      continue;
    }
    const baseBetter =
      (exactNormSet.has(base) && !exactNormSet.has(existing.base)) ||
      (exactNormSet.has(base) === exactNormSet.has(existing.base) &&
        base.length < existing.base.length);
    if (baseBetter) {
      seenSignatures.set(sig, { base, indices: sortedIndices });
    }
  }

  const groups: WordFamilyGroup[] = [];
  for (const { base, indices } of seenSignatures.values()) {
    const members = indices
      .map(idx => items[idx])
      .sort((a, b) => b.record.count - a.record.count || a.record.key.localeCompare(b.record.key));

    const totalCount = members.reduce((sum, m) => sum + m.record.count, 0);
    const primaryItem = members[0];
    const stemMatchMember = members.find(m => m.norm === base);
    const displayKey = stemMatchMember
      ? stemMatchMember.record.key
      : members.length === 1
        ? primaryItem.record.key
        : base;

    groups.push({
      id: `partial:${base}:${primaryItem.record.key}`,
      displayKey,
      baseStem: base,
      primaryRecordKey: primaryItem.record.key,
      totalCount,
      forms: members.map(m => ({
        key: m.record.key,
        normalizedForm: m.norm,
        primaryRawForm: m.record.rawForms[0]?.rawText ?? m.record.key,
        count: m.record.count,
        record: m.record,
      })),
    });
  }

  groups.sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.forms.length - a.forms.length ||
      a.displayKey.localeCompare(b.displayKey)
  );

  return groups;
}

/**
 * بناء وفهرسة مجموعات الصيغ المتصلة لكامل كلمات المستودع النشط دون أي تعديل على المستودع الأصلي
 */
export function buildWordFamilyGroups(
  repository: WordFrequencyRepository,
  searchMode: SearchMode,
  groupingMode: RelationGroupingMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): readonly WordFamilyGroup[] {
  const sig = `${groupingMode}|${buildNormSignature(searchMode, orthographicRules, mushafRasmRules)}`;
  let perRepo = familyGroupsCache.get(repository);
  if (!perRepo) {
    perRepo = new Map();
    familyGroupsCache.set(repository, perRepo);
  }
  const hit = perRepo.get(sig);
  if (hit) return hit;

  const items = getNormalizedRepositoryItems(
    repository,
    searchMode,
    orthographicRules,
    mushafRasmRules
  );

  const groups =
    groupingMode === 'affixes'
      ? buildAffixFamilyGroups(items)
      : buildPartialFamilyGroups(items);

  if (perRepo.size >= 12) {
    const oldest = perRepo.keys().next().value;
    if (oldest) perRepo.delete(oldest);
  }
  perRepo.set(sig, groups);
  return groups;
}

function computeExpectedCount(
  targetCount: number,
  relationType: FrequencyRelationType
): number | null {
  if (relationType === 'equal') return targetCount;
  if (relationType === 'half') return targetCount % 2 === 0 ? targetCount / 2 : null;
  if (relationType === 'double') return targetCount * 2;
  return null;
}

/**
 * إيجاد العلاقات الترددية بين المجموع المرجعي ومجموعات الكلمات المرشحة المجمّعة بنفس المنهجية
 */
export function findGroupedFrequencyRelationsForCount(
  input: GroupedFrequencyRelationInput
): GroupedFrequencyRelationResult {
  const {
    repository,
    targetCount,
    relationType,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules,
    excludedKeys,
    registry = DEFAULT_RELATION_REGISTRY,
  } = input;

  const def = registry.get(relationType);
  if (!def) {
    throw new Error(`نوع العلاقة الترددية غير مسجل: ${relationType}`);
  }

  if (!Number.isInteger(targetCount) || targetCount <= 0) {
    return {
      riwayah: repository.riwayah,
      level: repository.level,
      policyId: repository.policyId,
      searchMode,
      groupingMode,
      relationType,
      targetCount: 0,
      expectedCount: null,
      matches: [],
    };
  }

  const expectedCount = computeExpectedCount(targetCount, relationType);
  if (relationType === 'half' && targetCount % 2 !== 0) {
    return {
      riwayah: repository.riwayah,
      level: repository.level,
      policyId: repository.policyId,
      searchMode,
      groupingMode,
      relationType,
      targetCount,
      expectedCount: null,
      matches: [],
    };
  }

  const allGroups = buildWordFamilyGroups(
    repository,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules
  );

  const matches: WordFamilyGroup[] = [];
  for (const group of allGroups) {
    if (!def.matches(targetCount, group.totalCount)) continue;
    if (excludedKeys && group.forms.some(f => excludedKeys.has(f.key))) {
      continue;
    }
    matches.push(group);
  }

  matches.sort(
    (a, b) =>
      b.forms.length - a.forms.length ||
      b.totalCount - a.totalCount ||
      a.displayKey.localeCompare(b.displayKey)
  );

  return {
    riwayah: repository.riwayah,
    level: repository.level,
    policyId: repository.policyId,
    searchMode,
    groupingMode,
    relationType,
    targetCount,
    expectedCount,
    matches,
  };
}

export interface MergedExplorerFormItem {
  readonly key: string;
  readonly count: number;
  readonly primaryRawForm: string;
  readonly record: WordFrequencyRecord;
  readonly matchedOccurrences: readonly WordOccurrence[];
  readonly matchedRawForms: readonly RawFormCount[];
}

export interface MergedWordFormsSummary {
  readonly activeCount: number;
  readonly totalFormCount: number;
  readonly activeFormsCount: number;
  readonly totalFormsCount: number;
  readonly mergedOccurrences: readonly WordOccurrence[];
  readonly mergedRawForms: readonly RawFormCount[];
  readonly isMergedCollision: boolean;
  readonly graphicVariantsCount: number;
}

/**
 * تحويل مجموعة صيغ عائلية إلى عناصر موحّدة لعارض مستكشف الكلمات
 */
export function familyGroupToExplorerFormItems(
  group: WordFamilyGroup,
  repository: WordFrequencyRepository
): readonly MergedExplorerFormItem[] {
  return group.forms.map(form => ({
    key: form.key,
    count: form.count,
    primaryRawForm: form.primaryRawForm,
    record: form.record,
    matchedOccurrences: getOccurrencesForKey(repository, form.key),
    matchedRawForms: form.record.rawForms,
  }));
}

/**
 * دمج مواضع وصيغ العناصر النشطة في مستكشف الكلمات مع منع تكرار أي موضع في المصحف
 */
export function mergeExplorerFormItems(
  items: readonly MergedExplorerFormItem[],
  excludedKeys: ReadonlySet<string>
): MergedWordFormsSummary {
  const allOccMap = new Map<number, WordOccurrence>();
  const activeOccMap = new Map<number, WordOccurrence>();
  let activeFormsCount = 0;
  let isMergedCollision = false;
  let graphicVariantsCount = 0;

  for (const item of items) {
    for (const occ of item.matchedOccurrences) {
      if (!allOccMap.has(occ.id)) {
        allOccMap.set(occ.id, occ);
      }
    }
    if (excludedKeys.has(item.key)) continue;

    activeFormsCount++;
    if (item.record.isMergedCollision) isMergedCollision = true;
    graphicVariantsCount += item.record.graphicVariants.length;

    for (const occ of item.matchedOccurrences) {
      if (!activeOccMap.has(occ.id)) {
        activeOccMap.set(occ.id, occ);
      }
    }
  }

  const mergedOccurrences = Array.from(activeOccMap.values()).sort((a, b) => a.id - b.id);
  const rawFormCounts = new Map<string, number>();
  for (const occ of mergedOccurrences) {
    rawFormCounts.set(occ.rawText, (rawFormCounts.get(occ.rawText) || 0) + 1);
  }

  const mergedRawForms: RawFormCount[] = Array.from(rawFormCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([rawText, count]) => ({ rawText, count }));

  return {
    activeCount: mergedOccurrences.length,
    totalFormCount: allOccMap.size,
    activeFormsCount,
    totalFormsCount: items.length,
    mergedOccurrences,
    mergedRawForms,
    isMergedCollision,
    graphicVariantsCount,
  };
}

export function greatestCommonDivisor(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

export interface ExtendedGroupedRelationInput {
  readonly repository: WordFrequencyRepository;
  readonly targetCount: number;
  readonly criterion: Exclude<ExtendedRelationCriterion, 'cooccurrence' | 'compare'>;
  readonly searchMode: SearchMode;
  readonly groupingMode: RelationGroupingMode;
  readonly orthographicRules?: Partial<OrthographicRulesConfig>;
  readonly mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  readonly excludedKeys?: ReadonlySet<string>;
  readonly ratioDirection?: RatioDirection;
  readonly ratioFactor?: number;
  readonly complementTarget?: number;
  readonly tolerance?: number;
}

export interface ExtendedGroupedRelationMatch {
  readonly group: WordFamilyGroup;
  readonly delta: number;
}

export interface ExtendedGroupedRelationResult {
  readonly riwayah: Riwayah;
  readonly level: FrequencyLevel;
  readonly policyId: string;
  readonly searchMode: SearchMode;
  readonly groupingMode: RelationGroupingMode;
  readonly criterion: Exclude<ExtendedRelationCriterion, 'cooccurrence' | 'compare'>;
  readonly targetCount: number;
  readonly expectedCount: number | null;
  readonly rawExpectedCount: number | null;
  readonly effectiveTolerance: number;
  readonly isExactMatchOnly: boolean;
  readonly matches: readonly ExtendedGroupedRelationMatch[];
}

/**
 * تحويل المدخل الرقمي (بالأرقام الإنجليزية أو العربية الهندية) إلى عدد صحيح إذا كان الاستعلام رقماً صرفاً.
 */
export function parseRelationNumericInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ascii = trimmed
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06f0));
  if (!/^\d+$/.test(ascii)) return null;
  const parsed = Number(ascii);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function findExtendedGroupedFrequencyRelations(
  input: ExtendedGroupedRelationInput
): ExtendedGroupedRelationResult {
  const {
    repository,
    targetCount,
    criterion,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules,
    excludedKeys,
    ratioDirection = 'multiply',
    ratioFactor = 3,
    complementTarget = 114,
    tolerance = 0,
  } = input;

  const effTolerance =
    criterion === 'near'
      ? Math.max(1, Math.trunc(tolerance || 2))
      : Math.max(0, Math.trunc(tolerance || 0));

  if (!Number.isInteger(targetCount) || targetCount <= 0) {
    return {
      riwayah: repository.riwayah,
      level: repository.level,
      policyId: repository.policyId,
      searchMode,
      groupingMode,
      criterion,
      targetCount: 0,
      expectedCount: null,
      rawExpectedCount: null,
      effectiveTolerance: effTolerance,
      isExactMatchOnly: effTolerance === 0,
      matches: [],
    };
  }

  let rawExpected: number;
  if (criterion === 'equal' || criterion === 'near') {
    rawExpected = targetCount;
  } else if (criterion === 'half') {
    rawExpected = targetCount / 2;
  } else if (criterion === 'double') {
    rawExpected = targetCount * 2;
  } else if (criterion === 'ratio') {
    const safeFactor = Math.max(2, Math.trunc(ratioFactor || 3));
    rawExpected = ratioDirection === 'divide' ? targetCount / safeFactor : targetCount * safeFactor;
  } else {
    const safeComplement = Math.max(1, Math.trunc(complementTarget || 114));
    rawExpected = safeComplement - targetCount;
  }

  if (effTolerance === 0 && (!Number.isInteger(rawExpected) || rawExpected <= 0)) {
    return {
      riwayah: repository.riwayah,
      level: repository.level,
      policyId: repository.policyId,
      searchMode,
      groupingMode,
      criterion,
      targetCount,
      expectedCount: null,
      rawExpectedCount: rawExpected > 0 ? rawExpected : null,
      effectiveTolerance: 0,
      isExactMatchOnly: true,
      matches: [],
    };
  }

  const roundedExpected = Math.round(rawExpected);
  const expectedCount =
    effTolerance === 0
      ? rawExpected
      : roundedExpected > 0
        ? roundedExpected
        : rawExpected + effTolerance >= 1
          ? 1
          : null;

  if (expectedCount === null) {
    return {
      riwayah: repository.riwayah,
      level: repository.level,
      policyId: repository.policyId,
      searchMode,
      groupingMode,
      criterion,
      targetCount,
      expectedCount: null,
      rawExpectedCount: null,
      effectiveTolerance: effTolerance,
      isExactMatchOnly: effTolerance === 0,
      matches: [],
    };
  }

  const allGroups = buildWordFamilyGroups(
    repository,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules
  );

  const matches: ExtendedGroupedRelationMatch[] = [];
  for (const group of allGroups) {
    if (effTolerance === 0) {
      if (group.totalCount !== rawExpected) continue;
    } else {
      if (Math.abs(group.totalCount - rawExpected) > effTolerance) continue;
    }
    if (excludedKeys && group.forms.some(f => excludedKeys.has(f.key))) {
      continue;
    }
    const delta = Number.isInteger(rawExpected)
      ? group.totalCount - rawExpected
      : Number((group.totalCount - rawExpected).toFixed(2));
    matches.push({ group, delta });
  }

  matches.sort(
    (a, b) =>
      Math.abs(a.delta) - Math.abs(b.delta) ||
      b.group.forms.length - a.group.forms.length ||
      b.group.totalCount - a.group.totalCount ||
      a.group.displayKey.localeCompare(b.group.displayKey)
  );

  return {
    riwayah: repository.riwayah,
    level: repository.level,
    policyId: repository.policyId,
    searchMode,
    groupingMode,
    criterion,
    targetCount,
    expectedCount,
    rawExpectedCount: rawExpected,
    effectiveTolerance: effTolerance,
    isExactMatchOnly: effTolerance === 0,
    matches,
  };
}

const groupAyahSetsCache = new WeakMap<
  WordFrequencyRepository,
  Map<string, Map<string, ReadonlySet<number>>>
>();

function encodeAyahKey(surah: number, ayah: number): number {
  return surah * 1000 + ayah;
}

function getGroupAyahSets(
  repository: WordFrequencyRepository,
  searchMode: SearchMode,
  groupingMode: RelationGroupingMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): Map<string, ReadonlySet<number>> {
  const sig = `${groupingMode}|${buildNormSignature(searchMode, orthographicRules, mushafRasmRules)}`;
  let perRepo = groupAyahSetsCache.get(repository);
  if (!perRepo) {
    perRepo = new Map();
    groupAyahSetsCache.set(repository, perRepo);
  }
  const hit = perRepo.get(sig);
  if (hit) return hit;

  const groups = buildWordFamilyGroups(
    repository,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules
  );

  const result = new Map<string, ReadonlySet<number>>();
  for (const group of groups) {
    const set = new Set<number>();
    for (const form of group.forms) {
      for (const id of form.record.occurrenceIds) {
        const occ = repository.registry.getOccurrence(id);
        if (occ) {
          set.add(encodeAyahKey(occ.surah, occ.ayah));
        }
      }
    }
    result.set(group.id, set);
  }

  if (perRepo.size >= 8) {
    const oldest = perRepo.keys().next().value;
    if (oldest) perRepo.delete(oldest);
  }
  perRepo.set(sig, result);
  return result;
}

export type CooccurrenceSortMode = 'shared_count' | 'jaccard';

export interface SearchSpanItem {
  readonly spanId: string;
  readonly surah: number;
  readonly ayah: number;
  readonly rawMatchStart: number;
  readonly rawMatchEnd: number;
  readonly rawAyahText?: string;
  readonly rawText: string;
  readonly wordIndices?: readonly number[];
  readonly occurrenceId?: number;
}

export function computeMergedSearchSpansCount(spans: readonly SearchSpanItem[]): number {
  if (spans.length === 0) return 0;
  return countUniquePhysicalSpans(
    spans.map(sp => ({
      surahNumber: sp.surah,
      ayahNumber: sp.ayah,
      rawMatchStart: sp.rawMatchStart,
      rawMatchEnd: sp.rawMatchEnd,
      rawAyahText: sp.rawAyahText,
    })),
    { alignToTokenBounds: true }
  );
}

export function comprehensivePhraseOccsToSpanItems(
  occs: readonly ComprehensivePhraseOccurrence[]
): SearchSpanItem[] {
  return occs.map(occ => ({
    spanId: occ.id,
    surah: occ.surah,
    ayah: occ.ayah,
    rawMatchStart: occ.rawMatchStart,
    rawMatchEnd: occ.rawMatchEnd,
    rawAyahText: occ.rawAyahText,
    rawText: occ.rawText,
    wordIndices: occ.wordIndices,
  }));
}

export interface GroupedAyahCooccurrenceInput {
  readonly repository: WordFrequencyRepository;
  readonly targetOccurrences: readonly WordOccurrence[];
  readonly targetSpans?: readonly SearchSpanItem[];
  readonly searchMode: SearchMode;
  readonly groupingMode: RelationGroupingMode;
  readonly orthographicRules?: Partial<OrthographicRulesConfig>;
  readonly mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  readonly excludedKeys?: ReadonlySet<string>;
  readonly excludeCommonParticles?: boolean;
  readonly sortBy?: CooccurrenceSortMode;
}

export interface GroupedAyahCooccurrenceMatch {
  readonly group: WordFamilyGroup;
  readonly sharedAyahsCount: number;
  readonly candidateAyahsCount: number;
  readonly targetOverlapPercent: number;
  readonly jaccardPercent: number;
  readonly sharedAyahKeys: readonly number[];
}

export interface GroupedAyahCooccurrenceResult {
  readonly targetAyahsCount: number;
  readonly matches: readonly GroupedAyahCooccurrenceMatch[];
}

export function findGroupedAyahCooccurrences(
  input: GroupedAyahCooccurrenceInput
): GroupedAyahCooccurrenceResult {
  const {
    repository,
    targetOccurrences,
    targetSpans,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules,
    excludedKeys,
    excludeCommonParticles = true,
    sortBy = 'shared_count',
  } = input;

  const targetAyahSet = new Set<number>();
  if (targetSpans && targetSpans.length > 0) {
    for (const sp of targetSpans) {
      targetAyahSet.add(encodeAyahKey(sp.surah, sp.ayah));
    }
  } else {
    for (const occ of targetOccurrences) {
      targetAyahSet.add(encodeAyahKey(occ.surah, occ.ayah));
    }
  }
  const targetAyahsCount = targetAyahSet.size;
  if (targetAyahsCount === 0) {
    return { targetAyahsCount: 0, matches: [] };
  }

  const allGroups = buildWordFamilyGroups(
    repository,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules
  );
  const ayahSetsByGroupId = getGroupAyahSets(
    repository,
    searchMode,
    groupingMode,
    orthographicRules,
    mushafRasmRules
  );

  const targetAyahArr = Array.from(targetAyahSet);
  const matches: GroupedAyahCooccurrenceMatch[] = [];

  for (const group of allGroups) {
    if (excludedKeys && group.forms.some(f => excludedKeys.has(f.key))) {
      continue;
    }
    if (excludeCommonParticles) {
      const normalizedDisplay = normalizeWordForSearchMode(
        group.displayKey,
        'orthographic',
        DEFAULT_ORTHOGRAPHIC_RULES
      );
      if (
        FUNCTION_NON_STEMS.has(group.baseStem) ||
        FUNCTION_NON_STEMS.has(group.displayKey) ||
        FUNCTION_NON_STEMS.has(normalizedDisplay)
      ) {
        continue;
      }
    }

    const candidateAyahSet = ayahSetsByGroupId.get(group.id);
    if (!candidateAyahSet || candidateAyahSet.size === 0) continue;

    const sharedAyahKeys: number[] = [];
    for (let i = 0; i < targetAyahArr.length; i++) {
      const ak = targetAyahArr[i];
      if (candidateAyahSet.has(ak)) {
        sharedAyahKeys.push(ak);
      }
    }

    if (sharedAyahKeys.length === 0) continue;

    const sharedAyahsCount = sharedAyahKeys.length;
    const candidateAyahsCount = candidateAyahSet.size;
    const unionCount = targetAyahsCount + candidateAyahsCount - sharedAyahsCount;
    const targetOverlapPercent = Number(((sharedAyahsCount / targetAyahsCount) * 100).toFixed(1));
    const jaccardPercent =
      unionCount > 0 ? Number(((sharedAyahsCount / unionCount) * 100).toFixed(1)) : 0;

    matches.push({
      group,
      sharedAyahsCount,
      candidateAyahsCount,
      targetOverlapPercent,
      jaccardPercent,
      sharedAyahKeys,
    });
  }

  matches.sort((a, b) => {
    if (sortBy === 'jaccard') {
      return (
        b.jaccardPercent - a.jaccardPercent ||
        b.sharedAyahsCount - a.sharedAyahsCount ||
        b.group.totalCount - a.group.totalCount
      );
    }
    return (
      b.sharedAyahsCount - a.sharedAyahsCount ||
      b.jaccardPercent - a.jaccardPercent ||
      b.group.totalCount - a.group.totalCount
    );
  });

  return { targetAyahsCount, matches };
}

export function resolveCooccurrenceOccurrences(
  repository: WordFrequencyRepository,
  targetOccurrences: readonly WordOccurrence[],
  candidateGroup: WordFamilyGroup,
  sharedAyahKeys: readonly number[]
): WordOccurrence[] {
  const sharedSet = new Set<number>(sharedAyahKeys);
  const occMap = new Map<number, WordOccurrence>();

  for (const occ of targetOccurrences) {
    if (sharedSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
      occMap.set(occ.id, occ);
    }
  }
  for (const form of candidateGroup.forms) {
    for (const occ of getOccurrencesForKey(repository, form.key)) {
      if (sharedSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
        occMap.set(occ.id, occ);
      }
    }
  }

  return Array.from(occMap.values()).sort((a, b) => a.id - b.id);
}

export interface TwoWordComparisonResult {
  readonly countA: number;
  readonly countB: number;
  readonly ayahsCountA: number;
  readonly ayahsCountB: number;
  readonly gcd: number;
  readonly ratioA: number;
  readonly ratioB: number;
  readonly decimalRatioAtoB: number | null;
  readonly decimalRatioBtoA: number | null;
  readonly difference: number;
  readonly sharedAyahsCount: number;
  readonly sharedOccurrences: readonly WordOccurrence[];
  readonly sharedSpans?: readonly SearchSpanItem[];
}

export function compareTwoWordSelections(
  occurrencesA: readonly WordOccurrence[],
  occurrencesB: readonly WordOccurrence[]
): TwoWordComparisonResult {
  const mapA = new Map<number, WordOccurrence>();
  const mapB = new Map<number, WordOccurrence>();
  const ayahsA = new Set<number>();
  const ayahsB = new Set<number>();

  for (const occ of occurrencesA) {
    if (!mapA.has(occ.id)) {
      mapA.set(occ.id, occ);
      ayahsA.add(encodeAyahKey(occ.surah, occ.ayah));
    }
  }
  for (const occ of occurrencesB) {
    if (!mapB.has(occ.id)) {
      mapB.set(occ.id, occ);
      ayahsB.add(encodeAyahKey(occ.surah, occ.ayah));
    }
  }

  const countA = mapA.size;
  const countB = mapB.size;
  const gcd = greatestCommonDivisor(countA, countB);
  const ratioA = gcd > 0 ? countA / gcd : countA;
  const ratioB = gcd > 0 ? countB / gcd : countB;

  const sharedAyahSet = new Set<number>();
  for (const ak of ayahsA) {
    if (ayahsB.has(ak)) {
      sharedAyahSet.add(ak);
    }
  }

  const sharedOccMap = new Map<number, WordOccurrence>();
  for (const occ of mapA.values()) {
    if (sharedAyahSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
      sharedOccMap.set(occ.id, occ);
    }
  }
  for (const occ of mapB.values()) {
    if (sharedAyahSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
      sharedOccMap.set(occ.id, occ);
    }
  }

  return {
    countA,
    countB,
    ayahsCountA: ayahsA.size,
    ayahsCountB: ayahsB.size,
    gcd,
    ratioA,
    ratioB,
    decimalRatioAtoB: countB > 0 ? Number((countA / countB).toFixed(3)) : null,
    decimalRatioBtoA: countA > 0 ? Number((countB / countA).toFixed(3)) : null,
    difference: Math.abs(countA - countB),
    sharedAyahsCount: sharedAyahSet.size,
    sharedOccurrences: Array.from(sharedOccMap.values()).sort((a, b) => a.id - b.id),
  };
}

export function compareTwoSearchSelections(
  spansA: readonly SearchSpanItem[],
  spansB: readonly SearchSpanItem[],
  legacyOccsA: readonly WordOccurrence[] = [],
  legacyOccsB: readonly WordOccurrence[] = []
): TwoWordComparisonResult {
  const ayahsA = new Set<number>();
  const ayahsB = new Set<number>();

  for (const sp of spansA) {
    ayahsA.add(encodeAyahKey(sp.surah, sp.ayah));
  }
  for (const sp of spansB) {
    ayahsB.add(encodeAyahKey(sp.surah, sp.ayah));
  }

  const countA = computeMergedSearchSpansCount(spansA);
  const countB = computeMergedSearchSpansCount(spansB);
  const gcd = greatestCommonDivisor(countA, countB);
  const ratioA = gcd > 0 ? countA / gcd : countA;
  const ratioB = gcd > 0 ? countB / gcd : countB;

  const sharedAyahSet = new Set<number>();
  for (const ak of ayahsA) {
    if (ayahsB.has(ak)) {
      sharedAyahSet.add(ak);
    }
  }

  const sharedSpanMap = new Map<string, SearchSpanItem>();
  for (const sp of spansA) {
    if (sharedAyahSet.has(encodeAyahKey(sp.surah, sp.ayah))) {
      sharedSpanMap.set(`${sp.spanId}:A`, sp);
    }
  }
  for (const sp of spansB) {
    if (sharedAyahSet.has(encodeAyahKey(sp.surah, sp.ayah))) {
      sharedSpanMap.set(`${sp.spanId}:B`, sp);
    }
  }

  const sharedOccMap = new Map<number, WordOccurrence>();
  for (const occ of legacyOccsA) {
    if (sharedAyahSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
      sharedOccMap.set(occ.id, occ);
    }
  }
  for (const occ of legacyOccsB) {
    if (sharedAyahSet.has(encodeAyahKey(occ.surah, occ.ayah))) {
      sharedOccMap.set(occ.id, occ);
    }
  }

  const sharedSpans = Array.from(sharedSpanMap.values()).sort(
    (a, b) =>
      a.surah - b.surah ||
      a.ayah - b.ayah ||
      a.rawMatchStart - b.rawMatchStart
  );

  return {
    countA,
    countB,
    ayahsCountA: ayahsA.size,
    ayahsCountB: ayahsB.size,
    gcd,
    ratioA,
    ratioB,
    decimalRatioAtoB: countB > 0 ? Number((countA / countB).toFixed(3)) : null,
    decimalRatioBtoA: countA > 0 ? Number((countB / countA).toFixed(3)) : null,
    difference: Math.abs(countA - countB),
    sharedAyahsCount: sharedAyahSet.size,
    sharedOccurrences: Array.from(sharedOccMap.values()).sort((a, b) => a.id - b.id),
    sharedSpans,
  };
}

