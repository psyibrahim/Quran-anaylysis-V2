import { QuranAyah } from '../types';
import {
  areRasmBasesEquivalent,
  countUniquePhysicalSpans,
  decomposeRasmClusters,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  hasExplicitWrittenDiacritics,
  matchRasmClusters,
  MushafRasmRulesConfig,
  normalizeOrthographicText,
  OrthographicRulesConfig,
  parseSearchQuery,
  PhysicalSpanLike,
  RASM_ALEF_CHARS,
  RASM_HAMZA_SEAT_CHARS,
  RASM_TAA_CHARS,
  RasmBoundaryMode,
  RasmCluster,
  resolveMushafRasmRules,
  resolveOrthographicRules,
  SearchBoundaryMode,
  SearchMode,
  UnifiedQuranSearchEngine,
} from '../search';
import { tokenizeAyah } from '../search/tokenizer';
import {
  BASELINE_STANDARD_PROFILE,
  isAnalyticalSplitActive,
  StatisticalStandardProfile,
  tokenizeStatisticalUnitsDetailed,
} from './statisticalStandardsEngine';

export type WordBreakdownGroupingMode = 'exact' | 'affixes' | 'partial';

export interface WordBreakdownOccurrence {
  /** Unique occurrence id inside the Surah: `${ayahNumber}:${unitIndex}` or phrase span id */
  readonly id: string;
  readonly surahNumber: number;
  readonly ayahNumber: number;
  /** 1-based word index from `tokenizeAyah` for accurate verse highlighting */
  readonly wordIndex: number;
  /** All 1-based word indices covered by a multi-word phrase occurrence */
  readonly wordIndices?: readonly number[];
  /** UTF-16 match start in raw ayah text (present for phrase spans) */
  readonly rawMatchStart?: number;
  /** UTF-16 match end in raw ayah text (present for phrase spans) */
  readonly rawMatchEnd?: number;
  /** Original unit surface text in the active Mushaf */
  readonly rawText: string;
  /** Normalized form key under active SearchMode + normalization rules */
  readonly normalizedKey: string;
}

export interface WordBreakdownRawFormCount {
  readonly rawText: string;
  readonly count: number;
  readonly totalCount: number;
}

export interface WordBreakdownFormGroup {
  readonly key: string;
  readonly count: number;
  readonly totalCount: number;
  readonly primaryRawForm: string;
  readonly rawForms: readonly WordBreakdownRawFormCount[];
  readonly occurrences: readonly WordBreakdownOccurrence[];
}

export interface WordBreakdownExclusionState {
  readonly excludedFormKeys: ReadonlySet<string>;
  readonly excludedOccurrenceIds: ReadonlySet<string>;
  readonly excludedRawForms?: ReadonlySet<string>;
}

export interface SurahBreakdownIndex {
  readonly surahNumber: number;
  readonly occurrences: readonly WordBreakdownOccurrence[];
  readonly byNormalizedKey: ReadonlyMap<string, readonly WordBreakdownOccurrence[]>;
  readonly ayahTexts: ReadonlyMap<number, string>;
  readonly searchMode: SearchMode;
  readonly orthographicRules: OrthographicRulesConfig;
  readonly mushafRasmRules: MushafRasmRulesConfig;
}

export interface WordBreakdownQueryResult {
  readonly query: string;
  readonly terms: readonly string[];
  readonly isValid: boolean;
  readonly error?: string;
  readonly groupingMode: WordBreakdownGroupingMode;
  readonly forms: readonly WordBreakdownFormGroup[];
  readonly totalCount: number;
  readonly activeCount: number;
  readonly totalFormsCount: number;
  readonly activeFormsCount: number;
  readonly activeRawForms: readonly WordBreakdownRawFormCount[];
  readonly allMatchedOccurrences: readonly WordBreakdownOccurrence[];
  readonly activeOccurrences: readonly WordBreakdownOccurrence[];
}

// السوابق العربية المتصلة المعتمدة (متوافقة مع مختبر الترددات القرآنية)
const ALL_PROCLITICS: readonly string[] = [
  'افبال', 'فبال', 'وبال', 'فكال', 'وكال',
  'أفبال', 'ابال', 'أبال',
  'افبٱل', 'فبٱل', 'وبٱل', 'فكٱل', 'وكٱل',
  'ابٱل', 'أبٱل',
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

// كلمات وأدوات وظيفية لا يُجرد منها أصل عند اشتقاق الكلمة الافتراضية
const FUNCTION_NON_STEMS = new Set<string>([
  'من', 'في', 'عن', 'ان', 'او', 'ام', 'بل', 'قد', 'لم', 'لن', 'لو', 'هل', 'ما', 'لا', 'اذ', 'كل', 'كم', 'كي', 'ال', 'ٱل', 'يا',
  'الا', 'إلا', 'الى', 'إلى', 'على', 'ولا', 'فلا', 'وان', 'فان', 'بان', 'لان', 'كان', 'لولا', 'اما', 'إما', 'انما', 'كانما', 'حتى', 'لدى',
  'لعل', 'ليت', 'لكن', 'هما', 'هم', 'هن', 'كن', 'انهم', 'انكم', 'اننا', 'انه', 'انها', 'وانه', 'فانه',
  'ليس', 'منها', 'منهم', 'منكم', 'فيها', 'فيهم', 'عنهم', 'عنها', 'لهم', 'لكم', 'لنا', 'لها', 'بهم', 'بكم', 'بها', 'بنا',
  'عليهم', 'عليكم', 'علينا', 'عليه', 'عليها', 'اليهم', 'اليكم', 'الينا', 'اليه', 'اليها',
]);

// أسماء ثنائية الحروف يصح تجريد لواصقها عند اشتقاق الاستعلام الافتراضي
const BILATERAL_NOUN_STEMS = new Set<string>(['رب', 'يد', 'اب', 'اخ', 'دم', 'فم', 'حم']);

// صيغ لفظ الجلالة الخاصة في العربية والرسم العثماني (بما فيها تالله، اللهم، لله، ولله، فلله)
const ALLAH_ORTHO_FORMS = new Set<string>([
  'الله', 'والله', 'فالله', 'بالله', 'كالله', 'تالله', 'وتالله', 'فتالله', 'ابالله', 'وبالله', 'فبالله',
  'لله', 'ولله', 'فلله',
  'اللهم', 'واللهم', 'فاللهم', 'فللهم',
]);

const ALLAH_RASM_BASE_FORMS = new Set<string>([
  'الله', 'ٱلله',
  'والله', 'وٱلله', 'فالله', 'فٱلله', 'بالله', 'بٱلله', 'كالله', 'كٱلله',
  'تالله', 'تٱلله', 'وتالله', 'وتٱلله', 'فتالله', 'فتٱلله',
  'ابالله', 'ابٱلله', 'وبالله', 'وبٱلله', 'فبالله', 'فبٱلله',
  'لله', 'ولله', 'فلله',
  'اللهم', 'ٱللهم', 'واللهم', 'وٱللهم', 'فاللهم', 'فٱللهم', 'فللهم',
]);

function stripEdgePunctuation(raw: string): string {
  return raw
    .replace(/[\u06D6-\u06DC\u06DE-\u06ED\uFEFF\u200E\u200F]/g, '')
    .replace(/[.,،:؛!؟"'\(\)«»\-_\/\\\[\]۝۩۞]/g, '')
    .trim();
}

export function normalizeTokenForBreakdown(
  rawText: string,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): string {
  const cleanedRaw = stripEdgePunctuation(rawText);
  if (!cleanedRaw) return '';

  if (searchMode === 'orthographic') {
    const resolved = resolveOrthographicRules(orthographicRules);
    return normalizeOrthographicText(cleanedRaw, resolved).text.trim();
  }

  const resolvedRasm = resolveMushafRasmRules(mushafRasmRules);
  const clusters = decomposeRasmClusters(cleanedRaw);
  let out = '';
  for (const c of clusters) {
    if (c.isSpace) {
      if (out.length > 0 && !out.endsWith(' ')) {
        out += ' ';
      }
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
    if (c.hasDaggerAlif && ch !== '\u0670') {
      out += '\u0670';
    }
  }
  return out.trim();
}

function toAllahBareCheckKey(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF\u200E\u200F]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .trim();
}

function isAllahFamilyTerm(
  text: string,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>
): boolean {
  if (!text) return false;
  if (searchMode === 'orthographic') {
    const resolved = resolveOrthographicRules(orthographicRules);
    const norm = normalizeOrthographicText(text, resolved).text.trim();
    if (ALLAH_ORTHO_FORMS.has(norm)) return true;
  }
  const bare = toAllahBareCheckKey(text);
  return ALLAH_RASM_BASE_FORMS.has(bare);
}

function isExactWordMatchInRasm(
  rawWord: string,
  queryTerm: string,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): boolean {
  const wClusters = decomposeRasmClusters(stripEdgePunctuation(rawWord));
  const qClusters = decomposeRasmClusters(stripEdgePunctuation(queryTerm));
  if (wClusters.length === 0 || qClusters.length === 0) return false;
  if (wClusters.length !== qClusters.length) return false;

  const resolved = resolveMushafRasmRules(mushafRasmRules);
  return (
    matchRasmClusters(wClusters, qClusters, {
      ...resolved,
      matchScope: 'whole_word',
    }).length > 0
  );
}

function isValidAffixPairForOrthographicStem(
  wordNorm: string,
  stemNorm: string
): boolean {
  if (!wordNorm || !stemNorm) return false;
  if (wordNorm === stemNorm) return true;

  // حالة عائلة لفظ الجلالة (الله، والله، بالله، تالله، اللهم، لله، ولله، فلله...)
  if (ALLAH_ORTHO_FORMS.has(stemNorm) && ALLAH_ORTHO_FORMS.has(wordNorm)) {
    return true;
  }

  const candidateStems = new Set<string>([stemNorm]);
  if (stemNorm.endsWith('ة')) {
    candidateStems.add(`${stemNorm.slice(0, -1)}ت`);
  }
  if (stemNorm.endsWith('ى')) {
    candidateStems.add(`${stemNorm.slice(0, -1)}ا`);
  }

  for (const sForm of candidateStems) {
    const usesTransformedEnd = sForm !== stemNorm;
    let searchIdx = 0;
    while (searchIdx <= wordNorm.length - sForm.length) {
      const idx = wordNorm.indexOf(sForm, searchIdx);
      if (idx === -1) break;

      const prefix = wordNorm.slice(0, idx);
      const suffix = wordNorm.slice(idx + sForm.length);

      const prefixOk = prefix === '' || ALL_PROCLITIC_SET.has(prefix);
      const suffixOk = usesTransformedEnd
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
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): boolean {
  const cleanSurface = stripEdgePunctuation(rawSurface);
  const cleanTerm = stripEdgePunctuation(term);
  if (!cleanSurface || !cleanTerm) return false;

  // حالة عائلة لفظ الجلالة في رسم المصحف الحقيقي (الله، ٱلله، والله، بالله، تٱلله، ٱللهم، لله، ولله...)
  const termBare = toAllahBareCheckKey(cleanTerm);
  const surfaceBare = toAllahBareCheckKey(cleanSurface);
  if (ALLAH_RASM_BASE_FORMS.has(termBare) && ALLAH_RASM_BASE_FORMS.has(surfaceBare)) {
    return true;
  }

  const tClusters = decomposeRasmClusters(cleanSurface);
  const qClusters = decomposeRasmClusters(cleanTerm);
  if (tClusters.length === 0 || qClusters.length === 0) return false;

  const resolved = resolveMushafRasmRules(mushafRasmRules);
  const qLen = qClusters.length;
  const tLen = tClusters.length;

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
      isConjunctionVocativeDaggerYa;

    const suffixOk = suffixBase === '' || ENCLITIC_SET.has(suffixBase);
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

  const directSpans = matchRasmClusters(tClusters, qClusters, resolved);
  if (directSpans.length > 0 && tLen === qLen) return true;

  if (cleanTerm.endsWith('ة')) {
    const tVariant = `${cleanTerm.slice(0, -1)}ت`;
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
          const suffixBase = tClusters.slice(i + tVarClusters.length).map(c => c.rasmBase).join('');
          const prefixBase = tClusters.slice(0, i).map(c => c.rasmBase).join('');
          if (
            (prefixBase === '' || ALL_PROCLITIC_SET.has(prefixBase)) &&
            suffixBase.length > 0 &&
            suffixBase !== 'ني' &&
            ENCLITIC_SET.has(suffixBase)
          ) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

/**
 * تحديد الصيغة المرجعية الافتراضية لكلمة عند النقر عليها في سحابة المفردات
 */
export function deriveDefaultQueryForWord(
  rawWord: string,
  groupingMode: WordBreakdownGroupingMode,
  searchMode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): string {
  const norm = normalizeTokenForBreakdown(rawWord, searchMode, orthographicRules, mushafRasmRules);
  if (!norm) return '';
  if (groupingMode === 'exact') return norm;

  if (isAllahFamilyTerm(rawWord, searchMode, orthographicRules)) {
    return searchMode === 'mushaf_rasm' && !resolveMushafRasmRules(mushafRasmRules).unifyAlef
      ? 'ٱلله'
      : 'الله';
  }

  // في وضع رسم المصحف بدون توحيد، نبدأ بالتجريد الإملائي المحافظ للكشف عن السوابق/الضمائر فقط إن تطابق مع الكلمة
  const plainForStem =
    searchMode === 'orthographic'
      ? norm
      : decomposeRasmClusters(stripEdgePunctuation(rawWord))
          .filter(c => !c.isSpace)
          .map(c => c.rasmBase)
          .join('');

  if (FUNCTION_NON_STEMS.has(plainForStem) || FUNCTION_NON_STEMS.has(toAllahBareCheckKey(plainForStem))) {
    return norm;
  }

  const tryStrip = (candidate: string): string | null => {
    const prefixes = ['', ...ALL_PROCLITICS];
    const suffixes = ['', ...ENCLITICS];

    let bestStem: string | null = null;
    for (const p of prefixes) {
      if (p && !candidate.startsWith(p)) continue;
      const afterP = candidate.slice(p.length);
      for (const s of suffixes) {
        if (s && !afterP.endsWith(s)) continue;
        const core = afterP.slice(0, afterP.length - s.length);
        if (!core || FUNCTION_NON_STEMS.has(toAllahBareCheckKey(core))) continue;
        const bareCore = toAllahBareCheckKey(core);
        const minLen = BILATERAL_NOUN_STEMS.has(bareCore) ? 2 : 3;
        if (core.length < minLen) continue;
        if (!bestStem || core.length < bestStem.length) {
          bestStem = core;
        }
      }
    }
    return bestStem;
  };

  const derived = tryStrip(plainForStem);
  if (derived && derived !== plainForStem) {
    const matchesSelf =
      searchMode === 'orthographic'
        ? isValidAffixPairForOrthographicStem(norm, derived)
        : isValidAffixForMushafRasmEntry(rawWord, derived, mushafRasmRules);
    if (matchesSelf) return derived;
  }

  return norm;
}

export function buildBreakdownGroupId(
  groupingMode: WordBreakdownGroupingMode,
  query: string,
  searchMode: SearchMode = 'orthographic'
): string {
  const parsed = parseSearchQuery(query, { mode: searchMode });
  const modeSuffix = searchMode !== 'orthographic' ? `::${searchMode}` : '';

  if (parsed.terms.length <= 1) {
    const singleTerm = parsed.terms[0]?.trim() || query.trim();
    const singleBoundary =
      parsed.parsedTerms?.[0]?.boundaryMode ??
      parsed.termBoundaryModes?.[0] ??
      parsed.boundaryMode ??
      'none';
    const boundarySuffix =
      singleBoundary === 'ends_at_word_boundary' ? '::ends_at_word_boundary' : '';
    return `${groupingMode}::${singleTerm}${boundarySuffix}${modeSuffix}`;
  }

  const canonicalTerms = Array.from(
    new Set(
      parsed.terms
        .map((t, idx) => {
          const clean = t.trim();
          if (!clean) return '';
          const bm =
            parsed.parsedTerms?.[idx]?.boundaryMode ??
            parsed.termBoundaryModes?.[idx] ??
            parsed.boundaryMode ??
            'none';
          return bm === 'ends_at_word_boundary' ? `${clean}::end` : clean;
        })
        .filter(Boolean)
    )
  ).sort();

  return `${groupingMode}::${canonicalTerms.join('/')}${modeSuffix}`;
}

/**
 * فهرسة السورة النشطة لاستكشاف مفردات الآيات وتطبيق التجميع والإقصاء وقواعد الإملاء والرسم
 */
export function indexSurahForWordBreakdown(
  ayahs: readonly QuranAyah[],
  options: {
    searchMode: SearchMode;
    orthographicRules?: Partial<OrthographicRulesConfig>;
    mushafRasmRules?: Partial<MushafRasmRulesConfig>;
    profile?: StatisticalStandardProfile;
  }
): SurahBreakdownIndex {
  const {
    searchMode,
    orthographicRules,
    mushafRasmRules,
    profile = BASELINE_STANDARD_PROFILE,
  } = options;

  const resolvedOrtho = resolveOrthographicRules(orthographicRules);
  const resolvedRasm = resolveMushafRasmRules(mushafRasmRules);

  const occurrences: WordBreakdownOccurrence[] = [];
  const byNormalizedKey = new Map<string, WordBreakdownOccurrence[]>();
  const ayahTexts = new Map<number, string>();
  const surahNumber = ayahs[0]?.surahNumber ?? 1;
  const isSplitActive = isAnalyticalSplitActive(profile);
  const isMorphClitics = profile.wordRules.tokenizationStrategy === 'morphological_clitics';

  for (const ayah of ayahs) {
    const rawAyahText = ayah.textUthmani || ayah.textSimple || '';
    ayahTexts.set(ayah.numberInSurah, rawAyahText);

    const ayahTokens = tokenizeAyah(rawAyahText, surahNumber, ayah.numberInSurah).filter(
      t => t.type === 'word' && t.wordIndex !== null
    );

    if (!isSplitActive) {
      for (let i = 0; i < ayahTokens.length; i++) {
        const tok = ayahTokens[i];
        const normKey = normalizeTokenForBreakdown(
          tok.rawText,
          searchMode,
          resolvedOrtho,
          resolvedRasm
        );
        if (!normKey) continue;

        const occ: WordBreakdownOccurrence = {
          id: `${ayah.numberInSurah}:${tok.wordIndex}`,
          surahNumber,
          ayahNumber: ayah.numberInSurah,
          wordIndex: tok.wordIndex!,
          rawText: tok.rawText,
          normalizedKey: normKey,
        };
        occurrences.push(occ);
        const list = byNormalizedKey.get(normKey);
        if (list) {
          list.push(occ);
        } else {
          byNormalizedKey.set(normKey, [occ]);
        }
      }
      continue;
    }

    // عند تفعيل معيار فصل السوابق أو فصل واو العطف: نُفهرس الوحدات مع ربطها برقم الكلمة الأصلية للإبراز
    const detailedUnits = tokenizeStatisticalUnitsDetailed(rawAyahText, profile);
    let origTokenCursor = 0;
    let unitSeq = 0;

    for (const unit of detailedUnits) {
      if (unit.isDetachedPrefix && isMorphClitics) {
        continue;
      }
      const normKey = normalizeTokenForBreakdown(
        unit.text,
        searchMode,
        resolvedOrtho,
        resolvedRasm
      );
      if (!normKey) continue;

      let matchedIdx = origTokenCursor;
      while (
        matchedIdx < ayahTokens.length &&
        !(
          ayahTokens[matchedIdx].rawText.includes(unit.text) ||
          ((unit.wawPrefix === true || unit.splitKind === 'waw_prefix') && ayahTokens[matchedIdx].rawText.startsWith('و'))
        )
      ) {
        matchedIdx++;
      }
      if (matchedIdx < ayahTokens.length) {
        origTokenCursor = matchedIdx;
      }
      const mappedWordIndex = ayahTokens[origTokenCursor]?.wordIndex ?? unitSeq + 1;
      unitSeq++;

      const occ: WordBreakdownOccurrence = {
        id: `${ayah.numberInSurah}:u${unitSeq}:${mappedWordIndex}`,
        surahNumber,
        ayahNumber: ayah.numberInSurah,
        wordIndex: mappedWordIndex,
        rawText: unit.text,
        normalizedKey: normKey,
      };
      occurrences.push(occ);
      const list = byNormalizedKey.get(normKey);
      if (list) {
        list.push(occ);
      } else {
        byNormalizedKey.set(normKey, [occ]);
      }
    }
  }

  return {
    surahNumber,
    occurrences,
    byNormalizedKey,
    ayahTexts,
    searchMode,
    orthographicRules: resolvedOrtho,
    mushafRasmRules: resolvedRasm,
  };
}

interface PreparedBreakdownTerm {
  readonly raw: string;
  readonly norm: string;
  readonly hasWrittenDiacritics: boolean;
  readonly boundaryMode: SearchBoundaryMode;
}

function buildBreakdownSearchOptions(
  index: SurahBreakdownIndex,
  overrides?: {
    matchScope?: 'partial' | 'whole_word';
    boundaryMode?: SearchBoundaryMode;
  }
): {
  mode: SearchMode;
  orthographicRules?: OrthographicRulesConfig;
  mushafRasmRules?: MushafRasmRulesConfig;
  boundaryMode?: SearchBoundaryMode;
  rasmBoundaryMode?: RasmBoundaryMode;
} {
  const boundaryMode = overrides?.boundaryMode;
  if (index.searchMode === 'orthographic') {
    const orthographicRules: OrthographicRulesConfig = {
      ...index.orthographicRules,
      ...(overrides?.matchScope ? { matchScope: overrides.matchScope } : {}),
    };
    return {
      mode: 'orthographic',
      orthographicRules,
      ...(boundaryMode !== undefined ? { boundaryMode } : {}),
    };
  }

  const mushafRasmRules: MushafRasmRulesConfig = {
    ...index.mushafRasmRules,
    ...(overrides?.matchScope ? { matchScope: overrides.matchScope } : {}),
  };
  return {
    mode: 'mushaf_rasm',
    mushafRasmRules,
    ...(boundaryMode !== undefined
      ? { boundaryMode, rasmBoundaryMode: boundaryMode as RasmBoundaryMode }
      : {}),
  };
}

function doesOccurrenceMatchTerm(
  occ: WordBreakdownOccurrence,
  pt: PreparedBreakdownTerm,
  groupingMode: WordBreakdownGroupingMode,
  index: SurahBreakdownIndex,
  engine: UnifiedQuranSearchEngine,
  boundaryMode: SearchBoundaryMode = 'none'
): boolean {
  const term = pt.raw;
  const normTerm = pt.norm;
  if (!term.trim() || !normTerm) return false;

  if (index.searchMode === 'orthographic') {
    const cleanOcc = stripEdgePunctuation(occ.rawText);

    if (index.orthographicRules.matchScope === 'whole_word') {
      return engine.isTextMatch(
        cleanOcc,
        term,
        buildBreakdownSearchOptions(index, { matchScope: 'whole_word' })
      );
    }

    if (boundaryMode === 'ends_at_word_boundary') {
      return engine.isTextMatch(
        cleanOcc,
        term,
        buildBreakdownSearchOptions(index, {
          matchScope: 'partial',
          boundaryMode: 'ends_at_word_boundary',
        })
      );
    }

    const effectiveMode: WordBreakdownGroupingMode = groupingMode;

    if (effectiveMode === 'exact') {
      return engine.isTextMatch(
        cleanOcc,
        term,
        buildBreakdownSearchOptions(index, { matchScope: 'whole_word' })
      );
    }

    if (effectiveMode === 'affixes') {
      if (!isValidAffixPairForOrthographicStem(occ.normalizedKey, normTerm)) return false;
      const partialOptions = buildBreakdownSearchOptions(index, { matchScope: 'partial' });
      if (engine.isTextMatch(cleanOcc, term, partialOptions)) {
        return true;
      }
      const trimmedTerm = term.trim();
      if (trimmedTerm.endsWith('ة') && trimmedTerm.length >= 2) {
        const tVariant = `${trimmedTerm.slice(0, -1)}ت`;
        if (engine.isTextMatch(cleanOcc, tVariant, partialOptions)) {
          return true;
        }
        if (normTerm.endsWith('ة')) {
          const tStemNorm = `${normTerm.slice(0, -1)}ت`;
          let searchIdx = 0;
          while (searchIdx <= occ.normalizedKey.length - tStemNorm.length) {
            const idx = occ.normalizedKey.indexOf(tStemNorm, searchIdx);
            if (idx === -1) break;
            const prefix = occ.normalizedKey.slice(0, idx);
            const suffix = occ.normalizedKey.slice(idx + tStemNorm.length);
            if (
              (prefix === '' || ALL_PROCLITIC_SET.has(prefix)) &&
              suffix.length > 0 &&
              suffix !== 'ني' &&
              ENCLITIC_SET.has(suffix) &&
              engine.isTextMatch(cleanOcc, `${tVariant}${suffix}`, partialOptions)
            ) {
              return true;
            }
            searchIdx = idx + 1;
          }
        }
      }
      if (trimmedTerm.endsWith('ى') && trimmedTerm.length >= 2) {
        const alifVariant = `${trimmedTerm.slice(0, -1)}ا`;
        if (engine.isTextMatch(cleanOcc, alifVariant, partialOptions)) {
          return true;
        }
      }
      if (
        !pt.hasWrittenDiacritics &&
        ALLAH_ORTHO_FORMS.has(normTerm) &&
        ALLAH_ORTHO_FORMS.has(occ.normalizedKey)
      ) {
        return (
          engine.isTextMatch(cleanOcc, 'الله', partialOptions) ||
          engine.isTextMatch(cleanOcc, 'لله', partialOptions)
        );
      }
      return false;
    }

    return engine.isTextMatch(
      cleanOcc,
      term,
      buildBreakdownSearchOptions(index, { matchScope: 'partial' })
    );
  }

  // رسم المصحف الحقيقي
  if (index.mushafRasmRules.matchScope === 'whole_word') {
    return isExactWordMatchInRasm(occ.rawText, term, index.mushafRasmRules);
  }

  if (boundaryMode === 'ends_at_word_boundary') {
    return engine.isTextMatch(
      occ.rawText,
      term,
      buildBreakdownSearchOptions(index, {
        matchScope: 'partial',
        boundaryMode: 'ends_at_word_boundary',
      })
    );
  }

  if (groupingMode === 'exact') {
    return isExactWordMatchInRasm(occ.rawText, term, index.mushafRasmRules);
  }
  if (groupingMode === 'affixes') {
    return isValidAffixForMushafRasmEntry(occ.rawText, term, index.mushafRasmRules);
  }

  return engine.isTextMatch(
    occ.rawText,
    term,
    buildBreakdownSearchOptions(index, { matchScope: 'partial' })
  );
}

/**
 * تقييم استعلام (كلمة واحدة أو عدة كلمات مفصولة بـ /) داخل السورة النشطة مع تطبيق الإقصاءات
 */
export function evaluateWordBreakdownQuery(
  index: SurahBreakdownIndex,
  query: string,
  groupingMode: WordBreakdownGroupingMode,
  exclusions?: Partial<WordBreakdownExclusionState>
): WordBreakdownQueryResult {
  const parsed = parseSearchQuery(query, { mode: index.searchMode });
  const effectiveIndex = index;
  if (parsed.kind === 'empty') {
    return {
      query,
      terms: [],
      isValid: true,
      groupingMode,
      forms: [],
      totalCount: 0,
      activeCount: 0,
      totalFormsCount: 0,
      activeFormsCount: 0,
      activeRawForms: [],
      allMatchedOccurrences: [],
      activeOccurrences: [],
    };
  }
  if (parsed.kind === 'invalid') {
    return {
      query,
      terms: [],
      isValid: false,
      error: parsed.error || 'صيغة الاستعلام غير صالحة.',
      groupingMode,
      forms: [],
      totalCount: 0,
      activeCount: 0,
      totalFormsCount: 0,
      activeFormsCount: 0,
      activeRawForms: [],
      allMatchedOccurrences: [],
      activeOccurrences: [],
    };
  }

  const engine = getSharedSearchEngine();
  const terms = parsed.terms.map(t => t.trim()).filter(Boolean);
  const preparedTerms: PreparedBreakdownTerm[] = parsed.terms
    .map((rawTerm, termIndex): PreparedBreakdownTerm | null => {
      const term = rawTerm.trim();
      if (!term) return null;
      const cleanTerm = stripEdgePunctuation(term);
      const normRes =
        effectiveIndex.searchMode === 'orthographic'
          ? normalizeOrthographicText(cleanTerm, effectiveIndex.orthographicRules)
          : null;
      const norm =
        effectiveIndex.searchMode === 'orthographic'
          ? (normRes?.text.trim() ?? '')
          : normalizeTokenForBreakdown(
              term,
              effectiveIndex.searchMode,
              effectiveIndex.orthographicRules,
              effectiveIndex.mushafRasmRules
            );
      if (!norm) return null;
      const hasWrittenDiacritics =
        effectiveIndex.searchMode === 'orthographic' &&
        !effectiveIndex.orthographicRules.ignoreDiacriticsAndMarks &&
        hasExplicitWrittenDiacritics(normRes?.slotDiacritics);
      const termBoundaryMode: SearchBoundaryMode =
        parsed.parsedTerms?.[termIndex]?.boundaryMode ??
        parsed.termBoundaryModes?.[termIndex] ??
        parsed.boundaryMode ??
        (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');
      return {
        raw: term,
        norm,
        hasWrittenDiacritics,
        boundaryMode: termBoundaryMode,
      };
    })
    .filter((t): t is PreparedBreakdownTerm => t !== null);

  if (preparedTerms.length === 0) {
    return {
      query,
      terms,
      isValid: true,
      groupingMode,
      forms: [],
      totalCount: 0,
      activeCount: 0,
      totalFormsCount: 0,
      activeFormsCount: 0,
      activeRawForms: [],
      allMatchedOccurrences: [],
      activeOccurrences: [],
    };
  }

  const excludedForms = exclusions?.excludedFormKeys;
  const excludedOccs = exclusions?.excludedOccurrenceIds;
  const excludedRaws = exclusions?.excludedRawForms;

  // فصل عناصر الكلمة الواحدة عن العبارات المتتابعة؛ المسافة تعني عبارة متتابعة ولا تُجزّأ
  const singleTerms = preparedTerms.filter(pt => !pt.raw.includes(' '));
  const phraseTerms = preparedTerms.filter(pt => pt.raw.includes(' '));

  // جمع المواضع المطابقة دون تكرار عبر occ.id
  const matchedOccs: WordBreakdownOccurrence[] = [];
  const seenOccIds = new Set<string>();
  const formBuckets = new Map<string, WordBreakdownOccurrence[]>();

  const pushMatchedOcc = (occ: WordBreakdownOccurrence) => {
    if (seenOccIds.has(occ.id)) return;
    seenOccIds.add(occ.id);
    matchedOccs.push(occ);
    const bucket = formBuckets.get(occ.normalizedKey);
    if (bucket) {
      bucket.push(occ);
    } else {
      formBuckets.set(occ.normalizedKey, [occ]);
    }
  };

  if (singleTerms.length > 0) {
    for (const occ of effectiveIndex.occurrences) {
      let matched = false;
      for (const pt of singleTerms) {
        if (doesOccurrenceMatchTerm(occ, pt, groupingMode, effectiveIndex, engine, pt.boundaryMode)) {
          matched = true;
          break;
        }
      }
      if (!matched) continue;
      pushMatchedOcc(occ);
    }
  }

  const tokensCache = new Map<number, ReturnType<typeof tokenizeAyah>>();
  const getAyahTokens = (ayahNumber: number, ayahText: string) => {
    let cached = tokensCache.get(ayahNumber);
    if (!cached) {
      cached = tokenizeAyah(ayahText, index.surahNumber, ayahNumber);
      tokensCache.set(ayahNumber, cached);
    }
    return cached;
  };

  if (phraseTerms.length > 0) {
    const sortedAyahs = Array.from(index.ayahTexts.entries()).sort((a, b) => a[0] - b[0]);
    for (const [ayahNumber, ayahText] of sortedAyahs) {
      if (!ayahText) continue;
      const ayahTokens = getAyahTokens(ayahNumber, ayahText);

      for (const pt of phraseTerms) {
        const spans = engine.findMatchesInText(
          ayahText,
          pt.raw,
          buildBreakdownSearchOptions(effectiveIndex, { boundaryMode: pt.boundaryMode })
        );
        for (const sp of spans) {
          const id = `phrase:${ayahNumber}:${sp.rawStart}:${sp.rawEnd}`;
          const wordIndices: number[] = [];
          for (const tok of ayahTokens) {
            if (
              tok.type === 'word' &&
              tok.wordIndex !== null &&
              tok.endOffset > sp.rawStart &&
              tok.startOffset < sp.rawEnd
            ) {
              wordIndices.push(tok.wordIndex);
            }
          }
          const rawSlice = stripEdgePunctuation(ayahText.slice(sp.rawStart, sp.rawEnd));
          pushMatchedOcc({
            id,
            surahNumber: index.surahNumber,
            ayahNumber,
            wordIndex: wordIndices[0] ?? 1,
            wordIndices,
            rawMatchStart: sp.rawStart,
            rawMatchEnd: sp.rawEnd,
            rawText: rawSlice || pt.raw,
            normalizedKey: pt.norm,
          });
        }
      }
    }

    matchedOccs.sort((a, b) => {
      if (a.ayahNumber !== b.ayahNumber) return a.ayahNumber - b.ayahNumber;
      const startA = a.rawMatchStart ?? a.wordIndex * 1000;
      const startB = b.rawMatchStart ?? b.wordIndex * 1000;
      return startA - startB;
    });
  }

  const isOccExcluded = (occ: WordBreakdownOccurrence): boolean => {
    if (excludedForms?.has(occ.normalizedKey)) return true;
    if (excludedOccs?.has(occ.id)) return true;
    if (excludedRaws?.has(occ.rawText)) return true;
    return false;
  };

  const forms: WordBreakdownFormGroup[] = [];
  let activeFormsCount = 0;

  for (const [formKey, occs] of formBuckets.entries()) {
    const isFormExcluded = Boolean(excludedForms?.has(formKey));
    const rawMap = new Map<string, { totalCount: number; count: number }>();

    for (const occ of occs) {
      const entry = rawMap.get(occ.rawText) ?? { totalCount: 0, count: 0 };
      entry.totalCount += 1;
      if (!isOccExcluded(occ)) {
        entry.count += 1;
      }
      rawMap.set(occ.rawText, entry);
    }

    const rawForms: WordBreakdownRawFormCount[] = Array.from(rawMap.entries())
      .map(([rawText, counts]) => ({
        rawText,
        count: counts.count,
        totalCount: counts.totalCount,
      }))
      .sort((a, b) => b.totalCount - a.totalCount || a.rawText.localeCompare(b.rawText));

    const activeInForm = isFormExcluded
      ? 0
      : occs.reduce((sum, occ) => sum + (isOccExcluded(occ) ? 0 : 1), 0);

    if (!isFormExcluded && activeInForm > 0) {
      activeFormsCount += 1;
    }

    forms.push({
      key: formKey,
      count: activeInForm,
      totalCount: occs.length,
      primaryRawForm: rawForms[0]?.rawText ?? formKey,
      rawForms,
      occurrences: occs,
    });
  }

  forms.sort((a, b) => b.totalCount - a.totalCount || a.key.localeCompare(b.key));

  const activeOccurrences = matchedOccs.filter(occ => !isOccExcluded(occ));

  const activeRawMap = new Map<string, { totalCount: number; count: number }>();
  for (const occ of matchedOccs) {
    if (excludedForms?.has(occ.normalizedKey)) continue;
    const prev = activeRawMap.get(occ.rawText) ?? { totalCount: 0, count: 0 };
    prev.totalCount += 1;
    if (!isOccExcluded(occ)) {
      prev.count += 1;
    }
    activeRawMap.set(occ.rawText, prev);
  }

  const activeRawForms: WordBreakdownRawFormCount[] = Array.from(activeRawMap.entries())
    .map(([rawText, counts]) => ({
      rawText,
      count: counts.count,
      totalCount: counts.totalCount,
    }))
    .sort((a, b) => b.totalCount - a.totalCount || a.rawText.localeCompare(b.rawText));

  const toPhysicalSpan = (occ: WordBreakdownOccurrence): PhysicalSpanLike => {
    const ayahText = index.ayahTexts.get(occ.ayahNumber) ?? '';
    if (occ.rawMatchStart !== undefined && occ.rawMatchEnd !== undefined) {
      return {
        surahNumber: occ.surahNumber,
        ayahNumber: occ.ayahNumber,
        rawMatchStart: occ.rawMatchStart,
        rawMatchEnd: occ.rawMatchEnd,
        rawAyahText: ayahText,
      };
    }
    const ayahTokens = getAyahTokens(occ.ayahNumber, ayahText);
    const matchedToken = ayahTokens.find(t => t.wordIndex === occ.wordIndex);
    return {
      surahNumber: occ.surahNumber,
      ayahNumber: occ.ayahNumber,
      rawMatchStart: matchedToken?.startOffset ?? 0,
      rawMatchEnd: matchedToken?.endOffset ?? 0,
      rawAyahText: ayahText,
    };
  };

  const totalCount =
    phraseTerms.length > 0
      ? countUniquePhysicalSpans(matchedOccs.map(toPhysicalSpan), { alignToTokenBounds: true })
      : matchedOccs.length;
  const activeCount =
    phraseTerms.length > 0
      ? countUniquePhysicalSpans(activeOccurrences.map(toPhysicalSpan), {
          alignToTokenBounds: true,
        })
      : activeOccurrences.length;

  return {
    query,
    terms,
    isValid: true,
    groupingMode,
    forms,
    totalCount,
    activeCount,
    totalFormsCount: forms.length,
    activeFormsCount,
    activeRawForms,
    allMatchedOccurrences: matchedOccs,
    activeOccurrences,
  };
}
