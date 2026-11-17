import { findFarshCatalogEntry, IndexedFarshEntry } from '../../data/farshCatalog';
import { extractGraphemes } from './normalization';
import {
  AlignedSpan,
  ClassifiableWordUnit,
  DiffCategory,
  DifferenceUnit,
  GraphemeCluster,
  QuranWordUnit,
  VerificationStatus,
} from './types';

export interface SpanClassificationContext {
  surahNumber: number;
  spanIndex: number;
}

/**
 * Principle 2 Enforcement: strip `l4AlignmentHint` before entering classification logic.
 */
export function toClassifiableWordUnit(unit: QuranWordUnit): ClassifiableWordUnit {
  return {
    wordIndex: unit.wordIndex,
    sourceAyahNumber: unit.sourceAyahNumber,
    rawToken: unit.rawToken,
    cleanQuranic: unit.cleanQuranic,
    rawStartOffset: unit.rawStartOffset,
    rawEndOffset: unit.rawEndOffset,
    normalized: unit.normalized,
    attachedSymbols: unit.attachedSymbols,
    performanceSignals: unit.performanceSignals,
    graphemes: unit.graphemes,
    features: unit.features,
  };
}

function defaultFacets(): DifferenceUnit['facets'] {
  return {
    hasDaggerAlifDiff: false,
    isCompoundSplitJoin: false,
    isQiraahCandidate: false,
    isPerformanceOnly: false,
    has06ECMarker: false,
  };
}

function computeGraphemeDiffSpans(
  gK: GraphemeCluster[],
  gM: GraphemeCluster[]
): DifferenceUnit['charDiffSpans'] {
  const len = Math.max(gK.length, gM.length);
  const spans: DifferenceUnit['charDiffSpans'] = [];

  for (let i = 0; i < len; i++) {
    const kSlice = gK[i]?.rawSlice ?? '';
    const mSlice = gM[i]?.rawSlice ?? '';
    if (kSlice === mSlice) continue;
    const kBase = gK[i]?.base ?? '';
    const mBase = gM[i]?.base ?? '';
    let kind = 'diacritic_or_mark_diff';
    if (!kBase || !mBase) kind = 'length_diff';
    else if (kBase !== mBase) kind = 'base_diff';
    else if (gK[i]?.marks.includes('\u0670') !== gM[i]?.marks.includes('\u0670')) kind = 'dagger_alif_diff';
    spans.push({ kufiGraphemeIdx: i < gK.length ? i : -1, madaniGraphemeIdx: i < gM.length ? i : -1, kind });
  }
  return spans;
}

/**
 * Check if removing silat meem al-jam' (مُۥٓ vs مْ / مُ) makes L2 equal.
 */
function isPureSilatMeemJamDiff(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (!k.performanceSignals.hasSilatMeemJam && !m.performanceSignals.hasSilatMeemJam) {
    return false;
  }
  const stripSila = (s: string) =>
    s
      .replace(/م\u064F\u06E5\u0653?$/, 'م\u0652')
      .replace(/\u06D2/g, '\u0649')
      .replace(/\u064A/g, '\u0649');
  const normK = stripSila(k.normalized.l2).replace(/م\u0652?$/, 'م');
  const normM = stripSila(m.normalized.l2).replace(/م\u0652?$/, 'م');
  return normK === normM;
}

/**
 * Check if removing ONLY contextual tajweed marks (U+06E2 / U+06ED) unifies L1.
 */
function isPureTajweedMarkDiff(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (!k.performanceSignals.hasTajweedIqlabIdgham && !m.performanceSignals.hasTajweedIqlabIdgham) {
    return false;
  }
  const stripT = (s: string) => s.replace(/[\u06E2\u06ED]/g, '');
  return stripT(k.normalized.l1) === stripT(m.normalized.l1);
}

/**
 * Check if removing ONLY Madd Badal length/maddah marker unifies L2 while preserving hamza+alif.
 */
function isPureMaddBadalMarkerDiff(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (!k.performanceSignals.hasMaddBadalMarker && !m.performanceSignals.hasMaddBadalMarker) {
    return false;
  }
  const stripMaddMarker = (s: string) =>
    s.replace(/\u0653/g, '').replace(/\u0670/g, '').replace(/\u06D2/g, '\u0649');
  // Pure maddah mark difference on a madd-badal word where L3 is strictly identical
  return k.normalized.l3 === m.normalized.l3 && stripMaddMarker(k.normalized.l2) === stripMaddMarker(m.normalized.l2);
}

/**
 * Normalize verified corpus encoding conventions ONLY for encoding_convention classification:
 *  - Prefixed/medial wasla ٱ (U+0671) <-> bare ا (U+0627) when not replacing hamza
 *  - Initial ا[َُِ]?۟ (e.g. اُ۟عْبُدُواْ vs ٱعْبُدُوا۟) & silent medial و۟ (أُو۟لَٰٓئِكَ vs أُوْلَٰٓئِكَ)
 *  - Dotless Yaa ى (U+0649) after kasra/sukun <-> ي (U+064A) when paired with Madani ي / ے
 *  - Un-shadda'd relative pronouns ٱلَّذِى/ٱلَّذِينَ/ٱلَّتِى
 *  - Tanween fath placement before vs after final ى/ا (هُدًى vs هُدىٗ)
 */
function canonicalizeEncodingForComparison(l2: string, stripFinalTanweenOrder: boolean): string {
  let out = l2
    // Initial ا + optional harakah + ۟ (like اُ۟عْبُدُواْ) -> ٱ
    .replace(/^ا[\u064E\u064F\u0650]?\u06DF/, '\u0671')
    // Medial/prefixed ٱ -> ا
    .replace(/\u0671/g, '\u0627')
    // Silent و۟ in أُو۟لَٰٓئِكَ -> وْ
    .replace(/\u0648\u06DF/g, '\u0648\u0652')
    // Maghribi relative pronoun without shadda on lam: الذي/التي/الذين
    .replace(/ال[\u0651\u064E]*(ذِ|تِ)/g, 'الَّ$1')
    // Dotless Yaa after kasra or sukun (فِى, يَسْتَحْىِ, عُمْىٌ) -> ي (leaves Alif Maqsura after fatha untouched!)
    .replace(/([\u0650\u0652])\u0649/g, '$1\u064A');

  if (stripFinalTanweenOrder) {
    out = out.replace(/([\u064E\u064B])([\u0649\u0627])\u064B?/g, '$2\u064B');
  }
  return out;
}

function isPureEncodingConvention(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (k.normalized.l2 === m.normalized.l2) return true;

  if (k.features.hasDaggerAlif !== m.features.hasDaggerAlif) return false;
  if (k.features.daggerAlifBaseIndices.join(',') !== m.features.daggerAlifBaseIndices.join(',')) return false;

  const canK = canonicalizeEncodingForComparison(k.normalized.l2, true);
  const canM = canonicalizeEncodingForComparison(m.normalized.l2, true);
  if (canK === canM) return true;

  // Allow Kufi ى -> ي when Madani literally encoded it as U+06D2 (ے) and vowels/marks otherwise match
  if (m.cleanQuranic.includes('\u06D2')) {
    const canK2 = canK.replace(/\u0649(?=$|[\u064B-\u0653])/g, '\u064A');
    const canM2 = canM.replace(/\u0649(?=$|[\u064B-\u0653])/g, '\u064A');
    if (canK2 === canM2) return true;
  }

  return false;
}

/**
 * Verified Warsh Usul rule: Stationary Hamza Ibdal (ؤ -> و, ئ -> ي, أْ -> ا) at matching consonant position.
 * Strictly requires absence of U+06EC ambiguity markers and excludes Naql (لْأ / ال).
 */
function isCanonicalHamzaIbdal(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (
    k.features.hasNonInitial06EC ||
    m.features.hasNonInitial06EC ||
    k.features.has06ECBeforeVowelAtStart ||
    m.features.has06ECBeforeVowelAtStart
  ) {
    return false;
  }
  const kl3 = k.normalized.l3;
  const ml3 = m.normalized.l3;
  if (kl3 === ml3) return false;

  const hasWawIbdalPair =
    (k.normalized.l2.includes('ؤ\u0652') && ml3.includes('و') && !ml3.includes('ؤ')) ||
    (m.normalized.l2.includes('ؤ\u0652') && kl3.includes('و') && !kl3.includes('ؤ'));
  const hasYaaIbdalPair =
    ((k.normalized.l2.includes('ئ\u0652') || k.normalized.l2.includes('\u0654\u0652')) &&
      ml3.includes('ي') &&
      !ml3.includes('ئ')) ||
    ((m.normalized.l2.includes('ئ\u0652') || m.normalized.l2.includes('\u0654\u0652')) &&
      kl3.includes('ي') &&
      !kl3.includes('ئ'));
  const hasAlifIbdalPair =
    (k.normalized.l2.includes('أ\u0652') && ml3.includes('ا')) ||
    (m.normalized.l2.includes('أ\u0652') && kl3.includes('ا'));

  if (!hasWawIbdalPair && !hasYaaIbdalPair && !hasAlifIbdalPair) return false;

  const foldIbdal = (s: string) =>
    s
      .replace(/ٱ/g, 'ا')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/أ/g, 'ا')
      .replace(/\u0649/g, '\u064A');
  return foldIbdal(kl3) === foldIbdal(ml3);
}

/**
 * Check if L3 differs ONLY because one side writes dagger alif (ٰ) and the other writes explicit alif (ا).
 */
function isDaggerVsExplicitAlifEquiv(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  const hasDaggerDiff =
    k.features.hasDaggerAlif !== m.features.hasDaggerAlif ||
    k.features.daggerAlifBaseIndices.join(',') !== m.features.daggerAlifBaseIndices.join(',');
  if (!hasDaggerDiff) {
    return false;
  }
  const expandDaggerToExplicitAlif = (l2: string) =>
    canonicalizeEncodingForComparison(l2, false)
      .replace(/[\u064B-\u0653\u06E5\u06E6\u06EA]/g, '')
      .replace(/\u06DF$/g, '')
      .replace(/[\u0654\u0655]/g, 'ء')
      .replace(/\u0670/g, 'ا');

  const kExp = expandDaggerToExplicitAlif(k.normalized.l2);
  const mExp = expandDaggerToExplicitAlif(m.normalized.l2);
  return k.normalized.l3 !== m.normalized.l3 && kExp === mExp;
}

/**
 * Check if L3 differs ONLY because one side writes small yaa (ۦ U+06E6) and the other writes explicit yaa (ي U+064A),
 * e.g. إِبْرَٰهِۦمُ ↔ إِبْرَٰهِيمُ.
 */
function isSmallYaaVsExplicitYaaEquiv(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  if (!k.features.hasSmallYaa06E6 && !m.features.hasSmallYaa06E6) return false;
  const expandSmallYaa = (l2: string) =>
    canonicalizeEncodingForComparison(l2, false)
      .replace(/[\u064B-\u0653\u0670\u06E5\u06EA]/g, '')
      .replace(/\u06DF$/g, '')
      .replace(/[\u0654\u0655]/g, 'ء')
      .replace(/\u06E6/g, '\u064A');
  return expandSmallYaa(k.normalized.l2) === expandSmallYaa(m.normalized.l2);
}

function canonicalBaseSkeleton(u: ClassifiableWordUnit): string {
  return canonicalizeEncodingForComparison(u.normalized.l2, false)
    .replace(/[\u064B-\u0653\u0670\u06E5\u06E6\u06EA]/g, '')
    .replace(/\u06DF$/g, '')
    .replace(/[\u0654\u0655]/g, 'ء');
}

/**
 * Check if L3 differs ONLY by hamza seat glyph / extended carrier (e.g. ـٔ vs ئ, يـٔ vs ئ, ےـٔ vs ئ).
 */
function isPureHamzaSeatDiff(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  const normSeats = (s: string) =>
    s
      .replace(/ٱ/g, 'ا')
      .replace(/[\u064A\u0649]ء/g, 'ء') // يـٔ / ےـٔ -> ء (normalized from \u0654 -> ء in L3)
      .replace(/[\u0621\u0624\u0626]/g, 'ء');
  const kSkel = canonicalBaseSkeleton(k);
  const mSkel = canonicalBaseSkeleton(m);
  if (kSkel === mSkel) return false;
  return normSeats(kSkel) === normSeats(mSkel);
}

/**
 * Detect Warsh Naql / hamza-drop orthography (e.g. ٱلْأَرْضِ ↔ اِ۬لَارْضِ, ٱلْءَاخِرِ ↔ اِ۬لَاخِرِ, أَلِيمٌ ↔ اَلِيمُ, إِلَىٰ ↔ اِلَىٰ)
 * where one side writes a hamza seat (أ/إ/ء) and the other omits/merges it onto bare ا (or drops it after ل).
 */
function isNaqlHamzaOmissionDiff(k: ClassifiableWordUnit, m: ClassifiableWordUnit): boolean {
  const normNaql = (u: ClassifiableWordUnit) =>
    canonicalizeEncodingForComparison(u.normalized.l2, false)
      .replace(/[\u064B-\u0653\u06E5\u06E6\u06EA]/g, '')
      .replace(/\u06DF$/g, '')
      .replace(/[\u0654\u0655]/g, 'ء')
      .replace(/\u0670/g, 'ا')
      .replace(/[\u0623\u0625]/g, 'ا')
      .replace(/\u0621ا/g, 'ا')
      .replace(/الاء/g, 'الا')
      .replace(/\u0649/g, '\u064A');
  return normNaql(k) === normNaql(m);
}

function buildCatalogDifferenceUnit(
  unitId: string,
  spanId: string,
  surahNumber: number,
  kufiAyahNumber: number,
  madaniAyahNumbers: number[],
  affectedKufiIndices: number[],
  affectedMadaniIndices: number[],
  kufiText: string,
  madaniText: string,
  entry: IndexedFarshEntry,
  hasDaggerAlifDiff: boolean,
  isCompoundSplitJoin: boolean,
  has06ECMarker: boolean,
  gK?: GraphemeCluster[],
  gM?: GraphemeCluster[]
): DifferenceUnit {
  const secondaryTags: DiffCategory[] = [];
  if (entry.secondaryCategory && entry.secondaryCategory !== 'canonical_qiraah') {
    secondaryTags.push(entry.secondaryCategory);
  }
  if (hasDaggerAlifDiff && entry.daggerAlifTiedToQiraah && !secondaryTags.includes('rasm_orthography')) {
    secondaryTags.push('rasm_orthography');
  }

  return {
    unitId,
    spanId,
    surahNumber,
    kufiAyahNumber,
    madaniAyahNumbers,
    affectedKufiIndices,
    affectedMadaniIndices,
    kufiText,
    madaniText,
    charDiffSpans: computeGraphemeDiffSpans(
      gK ?? extractGraphemes(kufiText),
      gM ?? extractGraphemes(madaniText)
    ),
    primaryCategory: 'canonical_qiraah',
    secondaryTags,
    facets: {
      hasDaggerAlifDiff,
      isCompoundSplitJoin,
      isQiraahCandidate: false,
      isPerformanceOnly: false,
      has06ECMarker,
    },
    verificationStatus: 'verified',
    verificationMeta: {
      corpusVerified: true,
      scholarlyStatus: 'cited',
      sourceRef: entry.scholarlyRef,
      catalogId: entry.id,
      explanationAr: entry.ruleDescriptionAr,
    },
  };
}

/**
 * Classify a 1:1 pair of ClassifiableWordUnit objects.
 * Returns 0, 1, or 2 (at most 1 textual unit + optional attached symbol unit) DifferenceUnits.
 */
function classifyOneToOnePair(
  k: ClassifiableWordUnit,
  m: ClassifiableWordUnit,
  spanId: string,
  surahNumber: number,
  unitSeqOffset: number
): DifferenceUnit[] {
  const units: DifferenceUnit[] = [];
  const kAyah = k.sourceAyahNumber;
  const mAyahs = [m.sourceAyahNumber];
  let seq = unitSeqOffset;
  const nextUnitId = () => `${spanId}-u${seq++}`;

  // 1. Check attached Waqf / Mushaf symbols separately
  const kSyms = k.attachedSymbols.map(s => s.codePoint).join(',');
  const mSyms = m.attachedSymbols.map(s => s.codePoint).join(',');
  if (kSyms !== mSyms) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.attachedSymbols.map(s => s.raw).join('') || '—',
      madaniText: m.attachedSymbols.map(s => s.raw).join('') || '—',
      charDiffSpans: [],
      primaryCategory: 'waqf_and_mushaf_symbols',
      secondaryTags: [],
      facets: defaultFacets(),
      verificationStatus: 'non_substantive',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'not_applicable',
        explanationAr: 'اختلاف في علامات الوقف أو الرموز المصحفية الملحقة بالكلمة دون اختلاف في النص القرآني.',
      },
    });
  }

  // 2. Identical L1 Quranic text -> no textual DifferenceUnit
  if (k.normalized.l1 === m.normalized.l1) {
    return units;
  }

  const hasDaggerAlifDiff =
    k.features.hasDaggerAlif !== m.features.hasDaggerAlif ||
    k.features.daggerAlifBaseIndices.join(',') !== m.features.daggerAlifBaseIndices.join(',');
  const has06ECMarker =
    k.features.hasNonInitial06EC ||
    m.features.hasNonInitial06EC ||
    k.features.has06ECBeforeVowelAtStart ||
    m.features.has06ECBeforeVowelAtStart;

  // 3. Isolated Performance-Only checks (Silat Meem Al-Jam', Tajweed Iqlab/Idgham, Madd Badal marker)
  if (isPureSilatMeemJamDiff(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'diacritic_diff',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        isPerformanceOnly: true,
        performanceType: 'silat_meem_jam',
      },
      verificationStatus: 'non_substantive',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'not_applicable',
        explanationAr: 'أداء صوتي/نطقي خاص بصلة ميم الجمع عند ورش (مُۥٓ)؛ معزول عن الفروق النصية الأساسية.',
      },
    });
    return units;
  }

  if (isPureTajweedMarkDiff(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'encoding_convention',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        isPerformanceOnly: true,
        performanceType: 'tajweed_mark',
      },
      verificationStatus: 'non_substantive',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'not_applicable',
        explanationAr: 'اختلاف في رموز الإقلاب/الإدغام السياقية للتنوين (ۢ / ۭ) ضمن طبقة الأداء.',
      },
    });
    return units;
  }

  if (isPureMaddBadalMarkerDiff(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'diacritic_diff',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        isPerformanceOnly: true,
        performanceType: 'madd_badal',
      },
      verificationStatus: 'non_substantive',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'not_applicable',
        explanationAr: 'تمثيل إملائي لمد البدل وعلامة المد ضمن طبقة الأداء الصوتي.',
      },
    });
    return units;
  }

  // 4. Farsh Catalog Lookup BEFORE generic rules
  const catalogEntry = findFarshCatalogEntry(
    surahNumber,
    kAyah,
    mAyahs,
    k.normalized.l2,
    m.normalized.l2
  );

  // Rule 5 & Guard: Verified catalog entry promotes to canonical_qiraah ONLY if status === 'verified' AND no non-initial 06EC ambiguity
  if (catalogEntry && catalogEntry.status === 'verified' && !has06ECMarker) {
    units.push(
      buildCatalogDifferenceUnit(
        nextUnitId(),
        spanId,
        surahNumber,
        kAyah,
        mAyahs,
        [k.wordIndex],
        [m.wordIndex],
        k.cleanQuranic,
        m.cleanQuranic,
        catalogEntry,
        hasDaggerAlifDiff,
        false,
        false
      )
    );
    return units;
  }

  // 5. Pure Encoding Convention (L2 === L2 or Maghribi dotless Yaa / un-shadda'd relative / tanween placement)
  if (!has06ECMarker && isPureEncodingConvention(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'encoding_convention',
      secondaryTags: [],
      facets: defaultFacets(),
      verificationStatus: 'non_substantive',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'not_applicable',
        explanationAr: `توافق ترميزي في الرسم/الضبط الرقمي بين المصحفين مع اتحاد القراءة والنطق: (${k.cleanQuranic}) ↔ (${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  // 6. Strict Non-Initial / Pre-Vowel U+06EC Guard (NEVER canonical_qiraah)
  if (has06ECMarker) {
    const primaryCat: DiffCategory =
      k.normalized.l3 === m.normalized.l3
        ? 'diacritic_diff'
        : isPureHamzaSeatDiff(k, m)
        ? 'rasm_orthography'
        : 'diacritic_diff';

    const status: VerificationStatus =
      k.normalized.l3 === m.normalized.l3 || isPureHamzaSeatDiff(k, m) ? 'candidate' : 'unresolved';

    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: primaryCat,
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
        isQiraahCandidate: true,
        has06ECMarker: true,
      },
      verificationStatus: status,
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'pending_citation',
        catalogId: catalogEntry?.id,
        sourceRef: catalogEntry?.scholarlyRef,
        explanationAr:
          catalogEntry?.ruleDescriptionAr ||
          `موضع يتضمن علامة U+06EC غير الابتدائية أو السابقة لحركة البدء (${k.cleanQuranic} ↔ ${m.cleanQuranic})؛ يُصنَّف مرشحاً للمراجعة العلمية ولا يُرقّى تلقائياً.`,
      },
    });
    return units;
  }

  // 7. Verified Usul Rule: Canonical Stationary Hamza Ibdal (يُؤْمِنُونَ ↔ يُومِنُونَ)
  if (isCanonicalHamzaIbdal(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'canonical_qiraah',
      secondaryTags: ['rasm_orthography'],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
      },
      verificationStatus: 'verified',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'cited',
        sourceRef: 'أصول رواية ورش عن نافع: باب إبدال الهمزة الساكنة حرف مد من جنس حركة ما قبلها',
        explanationAr: `اختلاف قرائي موثق في إبدال الهمزة الساكنة عند ورش: (${k.cleanQuranic}) مقابل (${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  // 8. Dagger Alif Dual Handling (Decision 2)
  // Verified representational (dagger vs explicit ا with identical reading) -> rasm_orthography (verified)
  if (isDaggerVsExplicitAlifEquiv(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff: true,
      },
      verificationStatus: 'verified',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'cited',
        sourceRef: 'رسم المصاحف العثمانية: تمثيل الألف خنجرية أو صريحة مع اتحاد القراءة',
        explanationAr: `اختلاف تمثيل الألف في الرسم (خنجرية مقابل صريحة) مع اتحاد القراءة: (${k.cleanQuranic}) ↔ (${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  if (isSmallYaaVsExplicitYaaEquiv(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
      },
      verificationStatus: 'verified',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'cited',
        sourceRef: 'رسم المصاحف العثمانية: تمثيل الياء الصغيرة (ۦ) أو الصريحة (ي) مع اتحاد القراءة',
        explanationAr: `اختلاف تمثيل الياء في الرسم العثماني (ياء صغيرة مقابل صريحة): (${k.cleanQuranic}) ↔ (${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  // Uncatalogued dagger alif difference when L3 is equal -> rasm_orthography (candidate, NOT canonical_qiraah!)
  if (hasDaggerAlifDiff && k.normalized.l3 === m.normalized.l3) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff: true,
        isQiraahCandidate: true,
      },
      verificationStatus: 'candidate',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'pending_citation',
        catalogId: catalogEntry?.id,
        explanationAr: `اختلاف في إثبات الألف الخنجرية غير موثق في سجل الفرش المعتمد (${k.cleanQuranic} ↔ ${m.cleanQuranic})؛ يبقى مرشحاً للمراجعة العلمية.`,
      },
    });
    return units;
  }

  // 9. Remaining matching consonantal skeleton (L3 === L3 or canonicalBaseSkeleton equal) -> diacritic_diff / small-yaa rasm (candidate if not verified)
  const kSkel = canonicalBaseSkeleton(k);
  const mSkel = canonicalBaseSkeleton(m);
  if (k.normalized.l3 === m.normalized.l3 || kSkel === mSkel) {
    const isSmallYaaDiff =
      k.features.hasSmallYaa06E6 !== m.features.hasSmallYaa06E6 ||
      k.features.hasSmallYaa06E7 !== m.features.hasSmallYaa06E7;

    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: isSmallYaaDiff ? 'rasm_orthography' : 'diacritic_diff',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
        isQiraahCandidate: true,
      },
      verificationStatus: 'candidate',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'pending_citation',
        catalogId: catalogEntry?.id,
        explanationAr: isSmallYaaDiff
          ? `اختلاف في إثبات الياء الصغيرة أو كرسيها بالرسم العثماني (${k.cleanQuranic} ↔ ${m.cleanQuranic}).`
          : `اختلاف ضبط أو حركات أو إمالة مع اتحاد البنية الحرفية (${k.cleanQuranic} ↔ ${m.cleanQuranic})؛ مرشح للتحقق القرائي.`,
      },
    });
    return units;
  }

  // 10. Pure Hamza Seat Orthography difference (L3 differs only on hamza seat glyph)
  if (isPureHamzaSeatDiff(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
      },
      verificationStatus: 'verified',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'cited',
        sourceRef: 'رسم المصاحف العثمانية: اختلاف كرسي الهمزة بين المصحفين مع اتحاد اللفظ',
        explanationAr: `اختلاف في صورة كرسي الهمزة بالرسم العثماني: (${k.cleanQuranic}) ↔ (${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  // 10b. Warsh Naql / hamza-drop orthography (e.g. ٱلْأَرْضِ ↔ اِ۬لَارْضِ، أَلِيمٌ ↔ اَلِيمُ، إِلَىٰ ↔ اِلَىٰ)
  if (isNaqlHamzaOmissionDiff(k, m)) {
    units.push({
      unitId: nextUnitId(),
      spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: [k.wordIndex],
      affectedMadaniIndices: [m.wordIndex],
      kufiText: k.cleanQuranic,
      madaniText: m.cleanQuranic,
      charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
        isQiraahCandidate: true,
      },
      verificationStatus: 'candidate',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: 'pending_citation',
        catalogId: catalogEntry?.id,
        explanationAr: `اختلاف رسم/نقل لحركة الهمز أو صورته دون تبديل بنية الكلمة (${k.cleanQuranic} ↔ ${m.cleanQuranic}).`,
      },
    });
    return units;
  }

  // 11. True Lexical / Consonantal Variant (aligned 1:1 with differing consonantal skeleton, NEVER insertion_omission!)
  units.push({
    unitId: nextUnitId(),
    spanId,
    surahNumber,
    kufiAyahNumber: kAyah,
    madaniAyahNumbers: mAyahs,
    affectedKufiIndices: [k.wordIndex],
    affectedMadaniIndices: [m.wordIndex],
    kufiText: k.cleanQuranic,
    madaniText: m.cleanQuranic,
    charDiffSpans: computeGraphemeDiffSpans(k.graphemes, m.graphemes),
    primaryCategory: 'lexical_variant',
    secondaryTags: [],
    facets: {
      ...defaultFacets(),
      hasDaggerAlifDiff,
      isQiraahCandidate: true,
    },
    verificationStatus: 'candidate',
    verificationMeta: {
      corpusVerified: true,
      scholarlyStatus: 'pending_citation',
      catalogId: catalogEntry?.id,
      explanationAr: `اختلاف في الحروف/الألفاظ بين الكلمتين المتقابلتين (${k.cleanQuranic} ↔ ${m.cleanQuranic})؛ بانتظار التوثيق في سجل الفرش.`,
    },
  });

  return units;
}

/**
 * Classify a single AlignedSpan into 0 or more localized DifferenceUnits.
 * Enforces Principle 1 (identical words inside N:M spans never receive DifferenceUnits)
 * and Principle 2 (uses ClassifiableWordUnit only, completely blind to l4AlignmentHint).
 */
export function classifyAlignedSpan(
  span: AlignedSpan,
  context: SpanClassificationContext
): DifferenceUnit[] {
  const { surahNumber } = context;
  const kUnits = span.kufiUnits.map(toClassifiableWordUnit);
  const mUnits = span.madaniUnits.map(toClassifiableWordUnit);

  // 0. Basmalah uncounted in Madani (1:1 Al-Fatihah)
  if (span.relationKind === 'basmalah_uncounted') {
    const kText = kUnits.map(u => u.cleanQuranic).join(' ');
    return [
      {
        unitId: `${span.spanId}-u0`,
        spanId: span.spanId,
        surahNumber,
        kufiAyahNumber: kUnits[0]?.sourceAyahNumber ?? 1,
        madaniAyahNumbers: [],
        affectedKufiIndices: kUnits.map(u => u.wordIndex),
        affectedMadaniIndices: [],
        kufiText: kText,
        madaniText: '',
        charDiffSpans: [],
        primaryCategory: 'verse_boundary',
        secondaryTags: [],
        facets: defaultFacets(),
        verificationStatus: 'verified',
        verificationMeta: {
          corpusVerified: true,
          scholarlyStatus: 'cited',
          sourceRef: 'اختلاف عد الآي: البسملة آية أولى في الفاتحة عند الكوفيين وليست آية عند المدنيين',
          explanationAr: 'البسملة معدودة آية مستقلة في مصحف الكوفة (حفص)، ولا تُعدّ آية من الفاتحة في مصحف المدينة (ورش).',
        },
      },
    ];
  }

  // 1. Pure insertion/omission (1:0 or 0:1)
  if (kUnits.length === 1 && mUnits.length === 0) {
    const k = kUnits[0];
    const catalogEntry = findFarshCatalogEntry(surahNumber, k.sourceAyahNumber, [], k.normalized.l2, '');
    if (catalogEntry && catalogEntry.status === 'verified') {
      return [
        buildCatalogDifferenceUnit(
          `${span.spanId}-u0`,
          span.spanId,
          surahNumber,
          k.sourceAyahNumber,
          [],
          [k.wordIndex],
          [],
          k.cleanQuranic,
          '',
          catalogEntry,
          k.features.hasDaggerAlif,
          false,
          k.features.hasNonInitial06EC
        ),
      ];
    }
    return [
      {
        unitId: `${span.spanId}-u0`,
        spanId: span.spanId,
        surahNumber,
        kufiAyahNumber: k.sourceAyahNumber,
        madaniAyahNumbers: [],
        affectedKufiIndices: [k.wordIndex],
        affectedMadaniIndices: [],
        kufiText: k.cleanQuranic,
        madaniText: '',
        charDiffSpans: [],
        primaryCategory: 'insertion_omission',
        secondaryTags: [],
        facets: {
          ...defaultFacets(),
          isQiraahCandidate: true,
        },
        verificationStatus: 'candidate',
        verificationMeta: {
          corpusVerified: true,
          scholarlyStatus: 'pending_citation',
          explanationAr: `كلمة واردة في المصحف الكوفي (${k.cleanQuranic}) وغير واردة في هذا الموضع بالمصحف المدني.`,
        },
      },
    ];
  }

  if (kUnits.length === 0 && mUnits.length === 1) {
    const m = mUnits[0];
    const catalogEntry = findFarshCatalogEntry(surahNumber, m.sourceAyahNumber, [m.sourceAyahNumber], '', m.normalized.l2);
    if (catalogEntry && catalogEntry.status === 'verified') {
      return [
        buildCatalogDifferenceUnit(
          `${span.spanId}-u0`,
          span.spanId,
          surahNumber,
          m.sourceAyahNumber,
          [m.sourceAyahNumber],
          [],
          [m.wordIndex],
          '',
          m.cleanQuranic,
          catalogEntry,
          m.features.hasDaggerAlif,
          false,
          m.features.hasNonInitial06EC
        ),
      ];
    }
    return [
      {
        unitId: `${span.spanId}-u0`,
        spanId: span.spanId,
        surahNumber,
        kufiAyahNumber: m.sourceAyahNumber,
        madaniAyahNumbers: [m.sourceAyahNumber],
        affectedKufiIndices: [],
        affectedMadaniIndices: [m.wordIndex],
        kufiText: '',
        madaniText: m.cleanQuranic,
        charDiffSpans: [],
        primaryCategory: 'insertion_omission',
        secondaryTags: [],
        facets: {
          ...defaultFacets(),
          isQiraahCandidate: true,
        },
        verificationStatus: 'candidate',
        verificationMeta: {
          corpusVerified: true,
          scholarlyStatus: 'pending_citation',
          explanationAr: `كلمة واردة في المصحف المدني (${m.cleanQuranic}) وغير واردة في هذا الموضع بالمصحف الكوفي.`,
        },
      },
    ];
  }

  // 2. Standard 1:1
  if (kUnits.length === 1 && mUnits.length === 1) {
    return classifyOneToOnePair(kUnits[0], mUnits[0], span.spanId, surahNumber, 0);
  }

  // 3. Compound N:1 / 1:M / N:M — enforce Principle 1 by trimming identical boundary pairs first!
  const units: DifferenceUnit[] = [];
  let seq = 0;

  let kStart = 0;
  let mStart = 0;
  let kEnd = kUnits.length - 1;
  let mEnd = mUnits.length - 1;

  while (kStart < kEnd && mStart < mEnd && kUnits[kStart].normalized.l1 === mUnits[mStart].normalized.l1) {
    const pairUnits = classifyOneToOnePair(kUnits[kStart], mUnits[mStart], span.spanId, surahNumber, seq);
    units.push(...pairUnits);
    seq += pairUnits.length;
    kStart++;
    mStart++;
  }
  while (kEnd > kStart && mEnd > mStart && kUnits[kEnd].normalized.l1 === mUnits[mEnd].normalized.l1) {
    const pairUnits = classifyOneToOnePair(kUnits[kEnd], mUnits[mEnd], span.spanId, surahNumber, seq);
    units.push(...pairUnits);
    seq += pairUnits.length;
    kEnd--;
    mEnd--;
  }

  const kSub = kUnits.slice(kStart, kEnd + 1);
  const mSub = mUnits.slice(mStart, mEnd + 1);

  if (kSub.length === 1 && mSub.length === 1) {
    units.push(...classifyOneToOnePair(kSub[0], mSub[0], span.spanId, surahNumber, seq));
    return units;
  }

  const kAyah = kSub[0]?.sourceAyahNumber ?? kUnits[0]?.sourceAyahNumber ?? 1;
  const mAyahs = Array.from(new Set(mSub.map(u => u.sourceAyahNumber)));
  const kPhraseL2 = kSub.map(u => u.normalized.l2).join(' ');
  const mPhraseL2 = mSub.map(u => u.normalized.l2).join(' ');
  const kPhraseClean = kSub.map(u => u.cleanQuranic).join(' ');
  const mPhraseClean = mSub.map(u => u.cleanQuranic).join(' ');
  const hasDaggerAlifDiff =
    kSub.some(u => u.features.hasDaggerAlif) !== mSub.some(u => u.features.hasDaggerAlif);
  const has06EC = kSub.some(u => u.features.hasNonInitial06EC) || mSub.some(u => u.features.hasNonInitial06EC);

  const catalogEntry = findFarshCatalogEntry(surahNumber, kAyah, mAyahs, kPhraseL2, mPhraseL2);
  if (catalogEntry && catalogEntry.status === 'verified' && !has06EC) {
    units.push(
      buildCatalogDifferenceUnit(
        `${span.spanId}-u${seq++}`,
        span.spanId,
        surahNumber,
        kAyah,
        mAyahs,
        kSub.map(u => u.wordIndex),
        mSub.map(u => u.wordIndex),
        kPhraseClean,
        mPhraseClean,
        catalogEntry,
        hasDaggerAlifDiff,
        true,
        false
      )
    );
    return units;
  }

  // Compound orthographic split/join (e.g., بَعْدَمَا ↔ بَعْدَ مَا، مَا لِىَ ↔ مَالِيَ، وَأَلَّوِ ↔ وَأَن لَّوِ)
  const kConcatL3 = kSub.map(u => canonicalBaseSkeleton(u)).join('').replace(/\u0649/g, '\u064A');
  const mConcatL3 = mSub.map(u => canonicalBaseSkeleton(u)).join('').replace(/\u0649/g, '\u064A');
  const isCompoundOrthography =
    kConcatL3 === mConcatL3 ||
    span.alignmentCost.justification === 'concatenated_rasm' ||
    span.alignmentCost.justification === 'catalog_multiword_rule';

  if (isCompoundOrthography) {
    units.push({
      unitId: `${span.spanId}-u${seq++}`,
      spanId: span.spanId,
      surahNumber,
      kufiAyahNumber: kAyah,
      madaniAyahNumbers: mAyahs,
      affectedKufiIndices: kSub.map(u => u.wordIndex),
      affectedMadaniIndices: mSub.map(u => u.wordIndex),
      kufiText: kPhraseClean,
      madaniText: mPhraseClean,
      charDiffSpans: [],
      primaryCategory: 'rasm_orthography',
      secondaryTags: [],
      facets: {
        ...defaultFacets(),
        hasDaggerAlifDiff,
        isCompoundSplitJoin: true,
        has06ECMarker: has06EC,
      },
      verificationStatus: has06EC ? 'candidate' : 'verified',
      verificationMeta: {
        corpusVerified: true,
        scholarlyStatus: has06EC ? 'pending_citation' : 'cited',
        sourceRef: has06EC ? undefined : 'المقنع للداني: باب المقطوع والموصول في رسم المصاحف',
        explanationAr: `اختلاف رسم الوصل والفصل بين المصحفين: (${kPhraseClean}) ↔ (${mPhraseClean}).`,
      },
    });
    return units;
  }

  units.push({
    unitId: `${span.spanId}-u${seq++}`,
    spanId: span.spanId,
    surahNumber,
    kufiAyahNumber: kAyah,
    madaniAyahNumbers: mAyahs,
    affectedKufiIndices: kSub.map(u => u.wordIndex),
    affectedMadaniIndices: mSub.map(u => u.wordIndex),
    kufiText: kPhraseClean,
    madaniText: mPhraseClean,
    charDiffSpans: [],
    primaryCategory: 'lexical_variant',
    secondaryTags: [],
    facets: {
      ...defaultFacets(),
      hasDaggerAlifDiff,
      isCompoundSplitJoin: true,
      isQiraahCandidate: true,
      has06ECMarker: has06EC,
    },
    verificationStatus: 'candidate',
    verificationMeta: {
      corpusVerified: true,
      scholarlyStatus: 'pending_citation',
      explanationAr: `اختلاف لفظي مركب في النطاق (${kPhraseClean} ↔ ${mPhraseClean})؛ بانتظار التوثيق.`,
    },
  });

  return units;
}

/**
 * Compute zero-double-counting summary totals directly from unique DifferenceUnit IDs.
 */
export interface UniqueDifferenceSummary {
  totalUniqueUnits: number;
  totalUniqueSubstantiveDiffs: number;
  byPrimaryCategory: Record<DiffCategory, number>;
  byTagFilterMatch: Record<DiffCategory, number>;
  byVerificationStatus: Record<VerificationStatus, number>;
  performanceOnlyCount: number;
}

export function summarizeDifferenceUnits(units: DifferenceUnit[]): UniqueDifferenceSummary {
  const seen = new Set<string>();
  const byPrimaryCategory: Record<DiffCategory, number> = {
    identical: 0,
    lexical_variant: 0,
    insertion_omission: 0,
    canonical_qiraah: 0,
    rasm_orthography: 0,
    diacritic_diff: 0,
    encoding_convention: 0,
    waqf_and_mushaf_symbols: 0,
    verse_boundary: 0,
  };
  const byTagFilterMatch: Record<DiffCategory, number> = { ...byPrimaryCategory };
  const byVerificationStatus: Record<VerificationStatus, number> = {
    verified: 0,
    candidate: 0,
    unresolved: 0,
    non_substantive: 0,
  };

  let totalUniqueSubstantiveDiffs = 0;
  let performanceOnlyCount = 0;

  for (const unit of units) {
    if (seen.has(unit.unitId)) continue;
    seen.add(unit.unitId);

    byPrimaryCategory[unit.primaryCategory]++;
    byVerificationStatus[unit.verificationStatus]++;

    // A unit can match multiple UI filter tags without increasing totalUniqueUnits!
    const allTags = new Set<DiffCategory>([unit.primaryCategory, ...unit.secondaryTags]);
    for (const tag of allTags) {
      byTagFilterMatch[tag]++;
    }

    if (unit.facets.isPerformanceOnly) {
      performanceOnlyCount++;
    } else if (unit.verificationStatus !== 'non_substantive') {
      totalUniqueSubstantiveDiffs++;
    }
  }

  return {
    totalUniqueUnits: seen.size,
    totalUniqueSubstantiveDiffs,
    byPrimaryCategory,
    byTagFilterMatch,
    byVerificationStatus,
    performanceOnlyCount,
  };
}
