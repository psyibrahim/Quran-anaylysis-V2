// src/data/sahabaClusters.ts
// العناقيد السبعة الكبرى وفق تحزيب الصحابة المأثور (مع استقلال الفاتحة ووضع سورة ق في العنقود قبل الأخير)

import { SurahData, MushafType } from '../types';
import {
  DistributionSummary,
  ClusterCLRProfile,
  summarizeValuesDistribution,
  calculateJSDLetterSimilarity,
  calculateCadence3DSimilarity,
  calculateVerseEndingsSimilarity,
  calculateDiacriticsSimilarity,
  calculateVocabularySimilarity,
  computeClusterCLRProfile,
  resolveSurahMushaf
} from '../utils/similarityMetrics';
import type { StatisticalStandardProfile } from '../types/statisticalStandards';
import { getTerminalCategories, isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';

export interface SahabaClusterDef {
  id: number;
  key: string;
  name: string;
  traditionalLabel: string;
  subtitle: string;
  countRule: string;
  startSurah: number;
  endSurah: number;
  surahNumbers: number[];
  color: string;
  accentClass: string;
  badgeBg: string;
  description: string;
  thematicFocus: string;
}

export const SAHABA_CLUSTERS: SahabaClusterDef[] = [
  {
    id: 1,
    key: 'cluster-1',
    name: 'العنقود الأول',
    traditionalLabel: 'ثَـلَاثٌ',
    subtitle: 'السبع الطوال (القسم الأول)',
    countRule: '3 سور (البقرة، آل عمران، النساء)',
    startSurah: 2,
    endSurah: 4,
    surahNumbers: [2, 3, 4],
    color: '#0d9488', // Deep Teal / Forest
    accentClass: 'text-teal-400 border-teal-500/30 bg-teal-500/10',
    badgeBg: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    description: 'أطول سور القرآن وأعظمها تفصيلاً في التشريع، وأصول العقيدة، وبناء الأمة، وتثبيت قواعد المعاملات والمجتمع المسلم.',
    thematicFocus: 'التشريع، العقيدة، تنظيم المجتمع، والرد على أهل الكتاب'
  },
  {
    id: 2,
    key: 'cluster-2',
    name: 'العنقود الثاني',
    traditionalLabel: 'خَـمْسٌ',
    subtitle: 'السبع الطوال (القسم الثاني وتتمتها)',
    countRule: '5 سور (المائدة إلى التوبة)',
    startSurah: 5,
    endSurah: 9,
    surahNumbers: [5, 6, 7, 8, 9],
    color: '#2B7470', // Emerald
    accentClass: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    description: 'تكملة السبع الطوال؛ تمتزج فيها أحكام العقود والحل والحرمة، ومحاجة المشركين، ومصارع الأمم، وأحكام الجهاد والوفاء بالعهود.',
    thematicFocus: 'العقود، التحليل والتحريم، مصارع الأمم الخالية، والجهاد والمواثيق'
  },
  {
    id: 3,
    key: 'cluster-3',
    name: 'العنقود الثالث',
    traditionalLabel: 'سَـبْعٌ',
    subtitle: 'المِئُـون الأولى (القصص النبوي الشامل)',
    countRule: '7 سور (يونس إلى النحل)',
    startSurah: 10,
    endSurah: 16,
    surahNumbers: [10, 11, 12, 13, 14, 15, 16],
    color: '#f59e0b', // Amber
    accentClass: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    description: 'عائلة السور القصصية الكبرى التي يبلغ عدد آيات كل منها نحو مائة آية؛ تستعرض تاريخ الأنبياء (نوح، هود، صالح، يوسف، إبراهيم) وسنن الله الكونية.',
    thematicFocus: 'قصص الرسل، السنن الإلهية في الأمم، والتوحيد ودلائل الآفاق'
  },
  {
    id: 4,
    key: 'cluster-4',
    name: 'العنقود الرابع',
    traditionalLabel: 'تِـسْعٌ',
    subtitle: 'المِئُـون الوسطى (الآيات البينات والرسالات)',
    countRule: '9 سور (الإسراء إلى الفرقان)',
    startSurah: 17,
    endSurah: 25,
    surahNumbers: [17, 18, 19, 20, 21, 22, 23, 24, 25],
    color: '#84CC16', // Purple
    accentClass: 'text-[#79A9A0] border-[#2B7470]/30 bg-[#2B7470]/10',
    badgeBg: 'bg-[#2B7470]/20 text-[#79A9A0] border-[#2B7470]/40',
    description: 'مجموعة مئوية زاخرة بالعِبر والفتن الإنسانية الأربع (العلم، المال، السلطة، الدين)، مع مشاهد القيامة والآداب الاجتماعية.',
    thematicFocus: 'الفتن الكبرى، النبوة وتسلية النبي ﷺ، والآداب النورانية'
  },
  {
    id: 5,
    key: 'cluster-5',
    name: 'العنقود الخامس',
    traditionalLabel: 'إِحْدَى عَشْرَةَ',
    subtitle: 'المَثَانِي الأولى (الرنين والترنم البياني)',
    countRule: '11 سورة (الشعراء إلى يس)',
    startSurah: 26,
    endSurah: 36,
    surahNumbers: [26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36],
    color: '#B8935F', // Pink
    accentClass: 'text-gold-400 border-gold-500/30 bg-gold-500/10',
    badgeBg: 'bg-gold-500/20 text-gold-300 border-gold-500/40',
    description: 'تتميز بطول الفواصل واشتداد النغم الصوتي المؤثر، وتثبيت قلوب المؤمنين عبر استعراض مواكب المصلحين ونهاية المستكبرين، وتختم بقلب القرآن (يس).',
    thematicFocus: 'البيان المعجز، البراهين العقلية، ومواقف النصر والتمكين'
  },
  {
    id: 6,
    key: 'cluster-6',
    name: 'العنقود السادس',
    traditionalLabel: 'ثَلَاثَ عَشْرَةَ (وفق أصل الرواية / ملحقة بسورة ق)',
    subtitle: 'الحواميم والمسبحات والفتوحات (الصافات إلى ق)',
    countRule: '14 سورة (الصافات إلى سورة ق)',
    startSurah: 37,
    endSurah: 50,
    surahNumbers: [37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50],
    color: '#16A34A', // Cyan
    accentClass: 'text-green-400 border-green-500/30 bg-green-500/10',
    badgeBg: 'bg-green-500/20 text-green-300 border-green-500/40',
    description: 'يضم هذا العنقود سائر الحواميم السبعة (آل حم) وسور الفتوحات؛ وفي أصل حديث تحزيب الصحابة لأوس بن حذيفة عُد هذا الحزب "ثلاث عشرة" سورة منتهياً بالحجرات (49) على أن يبدأ المفصل بسورة ق (50). وقد أُلحقت سورة ق هنا بالعنقود السادس مع حفظ خصوصيتها كبداية المفصل.',
    thematicFocus: 'الحواميم السبعة، التنزيل وعظمة القرآن، وسورة ق المجيدة'
  },
  {
    id: 7,
    key: 'cluster-7',
    name: 'العنقود السابع',
    traditionalLabel: 'حِـزْبُ الْمُفَصَّلِ',
    subtitle: 'المفصل القرآني (الأصل من ق، وهنا من الذاريات إلى الناس)',
    countRule: '64 سورة (الذاريات إلى الناس)',
    startSurah: 51,
    endSurah: 114,
    surahNumbers: Array.from({ length: 64 }, (_, i) => 51 + i),
    color: '#f97316', // Orange
    accentClass: 'text-orange-400 border-orange-500/30 bg-orange-500/10',
    badgeBg: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    description: 'حزب المفصل لكثرة الفصل بين سوره بالبسملة؛ يضم قصار السور ذات الإيقاع الفاصل الحاسم والمشاهد الأخروية الجليلة وعقائد التوحيد الخالص (أصله عند جمهور القراء 65 سورة تبدأ من سورة ق حتى الناس).',
    thematicFocus: 'الدار الآخرة، قصر الفواصل، التوحيد الخالص، والتعويذات'
  }
];

// سورة الفاتحة ككيان مستقل تماماً ومفرد
export const AL_FATIHAH_META = {
  number: 1,
  name: 'سورة الفاتحة',
  englishName: 'Al-Faatiha',
  status: 'فاتحة الكتاب وأم القرآن (مستقلة عن الأحزاب السبعة)',
  note: 'لا تنتمي سورة الفاتحة إلى أيٍّ من العناقيد السبعة؛ فهي بمثابة الديباجة والمدخل الشامل للقرآن الكريم ومفتاح سائر سوره.'
};

export interface ClusterPermutationCellRef {
  dimension: 'letters_jsd' | 'diacritics' | 'vocabulary';
  dimensionLabel: string;
  observed: number;
  nullMean: number;
  nullSd: number;
  zScore: number;
  pRaw: number;
  q35: number;
  k10q35: number;
  isSignificantAtK5: boolean;
  practicalNote: string;
}

export interface ClusterPermutationReference {
  mushaf: MushafType;
  k5Summary: string;
  k10SensitivityNote: string;
  notableCells: ClusterPermutationCellRef[];
}

export const SAHABA_PERMUTATION_REFERENCES: Record<
  MushafType,
  Record<number, ClusterPermutationReference>
> = {
  kufi: {
    1: {
      mushaf: 'kufi',
      k5Summary: 'دال إحصائياً بعد ضبط الطول (K=5, m=35) في المفردات والحروف.',
      k10SensitivityNote: 'عند التضييق إلى K=10 (11 سورة فقط في الطبقة العليا) يرتفع q35 إلى 0.1382 (165 ثلاثية متاحة فقط).',
      notableCells: [
        {
          dimension: 'vocabulary',
          dimensionLabel: 'الاشتراك اللفظي (Weighted Jaccard)',
          observed: 31.13,
          nullMean: 21.46,
          nullSd: 2.93,
          zScore: 3.31,
          pRaw: 0.0008,
          q35: 0.0280,
          k10q35: 0.1382,
          isSignificantAtK5: true,
          practicalNote: 'أثر حقيقي وملموس (+9.67 نقطة مئوية فوق التوقع العشوائي المشروط بالطول).',
        },
        {
          dimension: 'letters_jsd',
          dimensionLabel: 'البنية الحرفية (1 - √JSD)',
          observed: 96.21,
          nullMean: 93.72,
          nullSd: 0.98,
          zScore: 2.54,
          pRaw: 0.0016,
          q35: 0.0280,
          k10q35: 0.1382,
          isSignificantAtK5: true,
          practicalNote: 'تمايز ثابت (+2.50 نقطة مئوية) في الحروف الأبجدية بعد تحييد الطول عند K=5.',
        },
      ],
    },
    3: {
      mushaf: 'kufi',
      k5Summary: 'تصل خلية التشكيل للدلالة الإحصائية في الكوفي عند K=5 (q35 = 0.0327) بفارق عملي هامشي جداً.',
      k10SensitivityNote: 'لا يصمد عند K=10 (q35 = 0.1295) ولا يبلغ الدلالة في المصحف المدني أصلاً (q35 = 0.1738).',
      notableCells: [
        {
          dimension: 'diacritics',
          dimensionLabel: 'التشكيل والحركات',
          observed: 99.90,
          nullMean: 99.74,
          nullSd: 0.09,
          zScore: 1.90,
          pRaw: 0.0028,
          q35: 0.0327,
          k10q35: 0.1295,
          isSignificantAtK5: true,
          practicalNote: 'دال إحصائياً في الكوفي فقط، لكن الفارق العملي ~0.17 نقطة مئوية فقط عند سقف يتجاوز 99.7%.',
        },
      ],
    },
  },
  madani: {
    1: {
      mushaf: 'madani',
      k5Summary: 'دال إحصائياً بعد ضبط الطول (K=5, m=35) في المفردات والحروف في المصحف المدني أيضاً.',
      k10SensitivityNote: 'عند K=10 يرتفع q35 إلى 0.2100–0.2216 لضيق فضاء الطبقة العليا.',
      notableCells: [
        {
          dimension: 'vocabulary',
          dimensionLabel: 'الاشتراك اللفظي (Weighted Jaccard)',
          observed: 30.86,
          nullMean: 21.08,
          nullSd: 2.91,
          zScore: 3.36,
          pRaw: 0.0008,
          q35: 0.0280,
          k10q35: 0.2100,
          isSignificantAtK5: true,
          practicalNote: 'أثر حقيقي ثابت (+9.78 نقطة مئوية فوق التوقع العشوائي المشروط بالطول).',
        },
        {
          dimension: 'letters_jsd',
          dimensionLabel: 'البنية الحرفية (1 - √JSD)',
          observed: 96.22,
          nullMean: 93.71,
          nullSd: 0.98,
          zScore: 2.56,
          pRaw: 0.0018,
          q35: 0.0315,
          k10q35: 0.2216,
          isSignificantAtK5: true,
          practicalNote: 'تمايز ثابت (+2.51 نقطة مئوية) في الحروف الأبجدية عند K=5 في رواية ورش.',
        },
      ],
    },
    3: {
      mushaf: 'madani',
      k5Summary: 'لا توجد أي خلية دالة إحصائياً بعد التصحيح (m=35) عند K=5 أو K=10 في المصحف المدني.',
      k10SensitivityNote: 'خلية التشكيل غير دالة في المدني عند K=5 (q35 = 0.1738) وعند K=10 (q35 = 0.4349).',
      notableCells: [
        {
          dimension: 'diacritics',
          dimensionLabel: 'التشكيل والحركات',
          observed: 99.87,
          nullMean: 99.71,
          nullSd: 0.10,
          zScore: 1.60,
          pRaw: 0.0188,
          q35: 0.1738,
          k10q35: 0.4349,
          isSignificantAtK5: false,
          practicalNote: 'غير دالة إحصائياً في المصحف المدني بعد تصحيح المقارنات المتعددة.',
        },
      ],
    },
  },
};

function getPermutationReference(clusterId: number, mushaf: MushafType): ClusterPermutationReference {
  const existing = SAHABA_PERMUTATION_REFERENCES[mushaf]?.[clusterId];
  if (existing) return existing;
  return {
    mushaf,
    k5Summary: 'لا تتجاوز أي من الأبعاد الخمسة عتبة الدلالة الإحصائية (q35 < 0.05) بعد ضبط طول السورة (K=5, m=35).',
    k10SensitivityNote: 'يبقى متسقاً عند فحص الحساسية K=10 (q35 ≥ 0.05 في جميع الخلايا).',
    notableCells: [],
  };
}

export interface ClusterHomogeneityDimensions {
  letters_jsd: DistributionSummary;
  cadence_3d: DistributionSummary;
  verse_endings: DistributionSummary;
  diacritics: DistributionSummary;
  vocabulary: DistributionSummary;
}

// حساب الإحصاءات الجامعة لكل عنقود
export interface ClusterComputedStats {
  clusterDef: SahabaClusterDef;
  mushaf: MushafType;
  surahs: SurahData[];
  totalSurahs: number;
  meccanCount: number;
  medinanCount: number;
  totalAyahs: number;
  totalWords: number;
  totalChars: number;
  avgAyahWords: number;
  avgAyahChars: number;
  percentageOfQuranAyahs: number;
  percentageOfQuranWords: number;
  percentageOfQuranChars: number;
  /** التجانس الحرفي المعتمد (1 - √JSD %) */
  intraClusterCohesion: number;
  /** التشابه الكوزيني الخام للحروف (مرجعي فقط) */
  lettersCosineCohesion: number;
  homogeneityDimensions: ClusterHomogeneityDimensions;
  clrProfile: ClusterCLRProfile;
  permutationReference: ClusterPermutationReference;
  dominantLetters: { letter: string; percentage: number; count: number }[];
}

const clusterStatsCache = new WeakMap<SurahData[], Map<string, ClusterComputedStats>>();

export function computeClusterStats(
  clusterDef: SahabaClusterDef,
  allSurahs: SurahData[],
  similarityMatrix?: number[][],
  explicitMushaf?: MushafType,
  activeProfile?: StatisticalStandardProfile
): ClusterComputedStats {
  const detectedMushaf: MushafType =
    explicitMushaf ||
    allSurahs.find(s => s.mushaf)?.mushaf ||
    resolveSurahMushaf(
      allSurahs.find(s => s.number === 2) ||
      allSurahs.find(s => s.number === 1) ||
      allSurahs[0]
    );

  const categorySymbols = activeProfile
    ? getTerminalCategories(activeProfile).map(c => c.symbol)
    : undefined;
  const wordRulesSig = activeProfile?.wordRules
    ? `${activeProfile.wordRules.tokenizationStrategy}:${activeProfile.wordRules.normalizeTaaMarbutaToHaaInLexical ? 1 : 0}:${activeProfile.wordRules.stripDiacriticsInLexical ? 1 : 0}:${activeProfile.wordRules.normalizeAlifsInLexical ? 1 : 0}:${activeProfile.wordRules.preserveStandaloneHamzaInLexical ? 1 : 0}`
    : 'default_wr';
  const profileKey = activeProfile
    ? `${activeProfile.id}:${activeProfile.hash || ''}:${wordRulesSig}:${categorySymbols?.length ?? 0}`
    : 'default_profile';

  const cacheKey = `${clusterDef.id}:${detectedMushaf}:${allSurahs.length}:${similarityMatrix ? 'm' : 'n'}:${profileKey}`;
  let perArrayCache = clusterStatsCache.get(allSurahs);
  if (perArrayCache && perArrayCache.has(cacheKey)) {
    return perArrayCache.get(cacheKey)!;
  }

  const surahs = allSurahs.filter(s => clusterDef.surahNumbers.includes(s.number));
  const useAnalyticalWords = isAnalyticalSplitActive(activeProfile);
  const resolveSurahWords = (s: SurahData) =>
    useAnalyticalWords ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;

  const totalQuranAyahs = allSurahs.reduce((sum, s) => sum + s.totalAyahs, 0);
  const totalQuranWords = allSurahs.reduce((sum, s) => sum + resolveSurahWords(s), 0);
  const totalQuranChars = allSurahs.reduce((sum, s) => sum + s.totalChars, 0);

  const totalSurahs = surahs.length;
  const meccanCount = surahs.filter(s => s.isMeccan).length;
  const medinanCount = surahs.filter(s => !s.isMeccan).length;

  const totalAyahs = surahs.reduce((sum, s) => sum + s.totalAyahs, 0);
  const totalWords = surahs.reduce((sum, s) => sum + resolveSurahWords(s), 0);
  const totalChars = surahs.reduce((sum, s) => sum + s.totalChars, 0);

  const avgAyahWords = totalAyahs > 0 ? Number((totalWords / totalAyahs).toFixed(2)) : 0;
  const avgAyahChars = totalAyahs > 0 ? Number((totalChars / totalAyahs).toFixed(1)) : 0;

  const percentageOfQuranAyahs = totalQuranAyahs > 0 ? Number(((totalAyahs / totalQuranAyahs) * 100).toFixed(2)) : 0;
  const percentageOfQuranWords = totalQuranWords > 0 ? Number(((totalWords / totalQuranWords) * 100).toFixed(2)) : 0;
  const percentageOfQuranChars = totalQuranChars > 0 ? Number(((totalChars / totalQuranChars) * 100).toFixed(2)) : 0;

  // 1. التشابه الكوزيني المرجعي للحروف (عبر المصفوفة 114×114 إن توفرت)
  let cosineSum = 0;
  let cosinePairs = 0;
  if (similarityMatrix && similarityMatrix.length === 114) {
    for (let i = 0; i < surahs.length; i++) {
      for (let j = i + 1; j < surahs.length; j++) {
        const idxA = surahs[i].number - 1;
        const idxB = surahs[j].number - 1;
        if (similarityMatrix[idxA] && similarityMatrix[idxA][idxB] !== undefined) {
          cosineSum += similarityMatrix[idxA][idxB];
          cosinePairs++;
        }
      }
    }
  }
  const lettersCosineCohesion = cosinePairs > 0 ? Number(((cosineSum / cosinePairs) * 100).toFixed(2)) : 0;

  // 2. حساب الأبعاد الخمسة المستقلة للتجانس الداخلي
  const lettersJsdVals: number[] = [];
  const cadence3dVals: number[] = [];
  const verseEndingsVals: number[] = [];
  const diacriticsVals: number[] = [];
  const vocabularyVals: number[] = [];

  for (let i = 0; i < surahs.length; i++) {
    for (let j = i + 1; j < surahs.length; j++) {
      const sA = surahs[i];
      const sB = surahs[j];
      lettersJsdVals.push(calculateJSDLetterSimilarity(sA, sB, categorySymbols));
      cadence3dVals.push(calculateCadence3DSimilarity(sA, sB, allSurahs, detectedMushaf));
      verseEndingsVals.push(calculateVerseEndingsSimilarity(sA, sB).similarity);
      diacriticsVals.push(calculateDiacriticsSimilarity(sA, sB));
      const vocabRes = calculateVocabularySimilarity(sA, sB, {
        mushaf: detectedMushaf,
        profile: activeProfile
      });
      if (vocabRes.isValid) {
        vocabularyVals.push(vocabRes.similarity);
      }
    }
  }

  const letters_jsd = summarizeValuesDistribution(lettersJsdVals);
  const homogeneityDimensions: ClusterHomogeneityDimensions = {
    letters_jsd,
    cadence_3d: summarizeValuesDistribution(cadence3dVals),
    verse_endings: summarizeValuesDistribution(verseEndingsVals),
    diacritics: summarizeValuesDistribution(diacriticsVals),
    vocabulary: summarizeValuesDistribution(vocabularyVals),
  };

  // المقياس الحرفي الأساسي المعتمد هو 1 - √JSD
  const intraClusterCohesion = letters_jsd.pairCount > 0
    ? Number(letters_jsd.mean.toFixed(2))
    : 0;

  // 3. تحليل مركز العنقود والسورة الأبعد في فضاء CLR (Jeffreys α=0.5)
  const clrProfile = computeClusterCLRProfile(surahs, categorySymbols);
  const permutationReference = getPermutationReference(clusterDef.id, detectedMushaf);

  // الفئات / الحروف المهيمنة على العنقود وفق المعيار النشط
  const letterTotals: { [char: string]: number } = {};
  if (categorySymbols && categorySymbols.length > 0) {
    categorySymbols.forEach(sym => {
      letterTotals[sym] = 0;
    });
    surahs.forEach(s => {
      if (s.letters && s.letters.plainCounts) {
        categorySymbols.forEach(sym => {
          letterTotals[sym] += s.letters.plainCounts[sym] || 0;
        });
      }
    });
  } else {
    surahs.forEach(s => {
      if (s.letters && s.letters.plainCounts) {
        Object.entries(s.letters.plainCounts).forEach(([letter, count]) => {
          letterTotals[letter] = (letterTotals[letter] || 0) + count;
        });
      }
    });
  }

  const dominantLetters = Object.entries(letterTotals)
    .map(([letter, count]) => ({
      letter,
      count,
      percentage: totalChars > 0 ? Number(((count / totalChars) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const result: ClusterComputedStats = {
    clusterDef,
    mushaf: detectedMushaf,
    surahs,
    totalSurahs,
    meccanCount,
    medinanCount,
    totalAyahs,
    totalWords,
    totalChars,
    avgAyahWords,
    avgAyahChars,
    percentageOfQuranAyahs,
    percentageOfQuranWords,
    percentageOfQuranChars,
    intraClusterCohesion,
    lettersCosineCohesion,
    homogeneityDimensions,
    clrProfile,
    permutationReference,
    dominantLetters
  };

  if (!perArrayCache) {
    perArrayCache = new Map();
    clusterStatsCache.set(allSurahs, perArrayCache);
  }
  perArrayCache.set(cacheKey, result);
  return result;
}

export interface SurahClusterDisplayInfo {
  id: number | 'fatihah';
  clusterNumber: number | null;
  name: string;
  shortLabel: string;
  traditionalLabel: string;
  color: string;
  badgeBg: string;
  accentClass: string;
  isFatihah: boolean;
  tooltip: string;
}

/**
 * إرجاع تعريف العنقود لسورة معينة (سورة الفاتحة ترجع null لأنها مستقلة)
 */
export function getSahabaClusterForSurah(surahNumber: number): SahabaClusterDef | null {
  if (surahNumber === 1) return null;
  return SAHABA_CLUSTERS.find(c => c.surahNumbers.includes(surahNumber)) || null;
}

/**
 * الحصول على بيانات العرض الإحصائي والبصري للعنقود الخاص بالسورة
 */
export function getSurahClusterDisplayInfo(surahNumber: number): SurahClusterDisplayInfo {
  if (surahNumber === 1) {
    return {
      id: 'fatihah',
      clusterNumber: null,
      name: 'فاتحة الكتاب',
      shortLabel: 'الفاتحة (مستقلة)',
      traditionalLabel: 'أم القرآن',
      color: '#f59e0b',
      badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      accentClass: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
      isFatihah: true,
      tooltip: 'سورة الفاتحة: فاتحة الكتاب وأم القرآن (مستقلة عن الأحزاب السبعة)'
    };
  }

  const cluster = SAHABA_CLUSTERS.find(c => c.surahNumbers.includes(surahNumber));
  if (cluster) {
    return {
      id: cluster.id,
      clusterNumber: cluster.id,
      name: cluster.name,
      shortLabel: `عنقود ${cluster.id} (${cluster.traditionalLabel})`,
      traditionalLabel: cluster.traditionalLabel,
      color: cluster.color,
      badgeBg: cluster.badgeBg,
      accentClass: cluster.accentClass,
      isFatihah: false,
      tooltip: `${cluster.name} (${cluster.traditionalLabel}) • ${cluster.subtitle} • ${cluster.countRule}`
    };
  }

  return {
    id: 0,
    clusterNumber: 0,
    name: 'غير مصنف',
    shortLabel: 'غير مصنف',
    traditionalLabel: '',
    color: '#6F7F7B',
    badgeBg: 'bg-ink-500/20 text-ink-300 border-ink-500/30',
    accentClass: 'text-ink-400 border-ink-500/30 bg-ink-500/10',
    isFatihah: false,
    tooltip: ''
  };
}
