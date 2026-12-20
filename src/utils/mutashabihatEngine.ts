import { QuranSurahCorpus, QuranAyah } from '../types';
import { 
  MutashabihatGroup, 
  QuranLocation, 
  SimilarityCategory, 
  DocumentationLevel,
  QuranWordAnalysis,
  QuranWordLayers,
  MorphologicalConfidence,
  PartOfSpeech,
  GrammaticalNumber,
  MorphologicalAnalysis
} from '../types/mutashabihat';
import { QURAN_60_AHZAB } from '../data/quranHizbBoundaries';
import {
  normalizeTokenForComparison,
  normalizeTokenConservative,
  normalizeTokenExpanded,
  tokenizeQuranText,
  buildLogicalComparisonUnits,
} from './mutashabihatDiff';
import { analyzeWawToken } from './statisticalStandardsEngine';

/**
 * Calculate the exact Hizb (1 to 60) for a given surah number and ayah number.
 * Supports optional numberInHafs mapping for cross-mushaf boundary precision.
 */
export function getHizbForVerse(
  surahNumber: number,
  verseNumber: number,
  numberInHafs?: number[]
): number {
  const effectiveVerse = (numberInHafs && numberInHafs.length > 0) ? numberInHafs[0] : verseNumber;
  let matchedHizb = 1;
  for (const h of QURAN_60_AHZAB) {
    if (h.surahNumber < surahNumber || (h.surahNumber === surahNumber && h.startAyah <= effectiveVerse)) {
      matchedHizb = h.hizb;
    } else {
      break;
    }
  }
  return matchedHizb;
}

/**
 * Helper to construct a QuranLocation from corpus data.
 * When isHafsReference is true (the default for canonical references),
 * matching uses the unified Hafs reference system (numberInHafs in Madani/Warsh corpus)
 * while preserving the authentic native verse numbering and text of the active mushaf.
 */
export function createQuranLocation(
  corpus: QuranSurahCorpus[],
  surahNumber: number,
  verseNumber: number,
  notes?: string,
  isHafsReference: boolean = true
): QuranLocation | null {
  const surah = corpus.find(s => s.number === surahNumber);
  if (!surah) return null;

  let ayah: QuranAyah | undefined;

  if (isHafsReference) {
    // 1. Cross-mushaf canonical matching using numberInHafs mapping (for Madani / Warsh corpus)
    ayah = surah.ayahs.find(a => a.numberInHafs && a.numberInHafs.includes(verseNumber));
    // 2. Direct fallback to numberInSurah (for Hafs corpus where numberInHafs is absent)
    if (!ayah) {
      ayah = surah.ayahs.find(a => a.numberInSurah === verseNumber);
    }
  } else {
    // Direct native numberInSurah lookup within the active corpus
    ayah = surah.ayahs.find(a => a.numberInSurah === verseNumber);
  }

  if (!ayah) return null;

  return {
    surahNumber,
    surahName: surah.name,
    verseNumber: ayah.numberInSurah,
    juz: ayah.juz || 1,
    hizb: getHizbForVerse(surahNumber, ayah.numberInSurah, ayah.numberInHafs),
    page: ayah.page || 1,
    textUthmani: ayah.textUthmani || ayah.textSimple,
    notes
  };
}

/**
 * Pre-compiled, Scholarly Curated Mutashabihat Groups
 * Meticulously documented with verified classical sources (درة التنزيل، البرهان للكرماني، ملاك التأويل، فتح الرحمن)
 */
export function getCuratedMutashabihatGroups(corpus: QuranSurahCorpus[]): MutashabihatGroup[] {
  const curatedDefs: Array<{
    id: string;
    title: string;
    commonPhrase: string;
    category: SimilarityCategory;
    description: string;
    differencesSummary: string;
    scholarlySource: string;
    documentationLevel: DocumentationLevel;
    locations: Array<{ surah: number; verse: number; note: string }>;
  }> = [
    {
      id: 'curated_1',
      title: 'قتل الأنبياء: بغير الحق أم بغير حق',
      commonPhrase: 'وَيَقْتُلُونَ النَّبِيِّينَ بِغَيْرِ',
      category: 'word_addition_deletion',
      description: 'مقارنة بين سورتي البقرة وآل عمران في وصف قتل بني إسرائيل للأنبياء، وتوجيه التعريف والتنكير.',
      differencesSummary: 'في البقرة (التعريف: بِغَيْرِ ٱلْحَقِّ)؛ وفي آل عمران (التنكير: بِغَيْرِ حَقٍّ) وموضع آخر بصيغة (الْأَنْبِيَاءَ بِغَيْرِ حَقٍّ).',
      scholarlySource: 'الخطيب الإسكافي في «درة التنزيل وغرة التأويل»، وابن الزبير الغرناطي في «ملاك التأويل». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 2, verse: 61, note: 'وَيَقْتُلُونَ النَّبِيِّينَ بِغَيْرِ ٱلْحَقِّ (معرّفة بـ ال لتقدم ذكر الحقوق المنقوضة في الآيات السابقة)' },
        { surah: 3, verse: 112, note: 'وَيَقْتُلُونَ الْأَنْبِيَاءَ بِغَيْرِ حَقٍّ (منكّرة لاستغراق نفي جنس الحق عن فعلهم)' },
        { surah: 3, verse: 21, note: 'وَيَقْتُلُونَ النَّبِيِّينَ بِغَيْرِ حَقٍّ (منكّرة ومسبوقة بإن الذين يكفرون)' }
      ]
    },
    {
      id: 'curated_2',
      title: 'بنو إسرائيل: الشفاعة والعدل (البقرة 48 مقابل 123)',
      commonPhrase: 'وَاتَّقُوا يَوْمًا لَا تَجْزِي نَفْسٌ عَنْ نَفْسٍ شَيْئًا',
      category: 'order_variation',
      description: 'تقديم الشفاعة على العدل في الآية 48 وتأخيرها في الآية 123 مع تبديل نفي القبول والنفع.',
      differencesSummary: 'في الآية 48: (وَلَا يُقْبَلُ مِنْهَا شَفَاعَةٌ وَلَا يُؤْخَذُ مِنْهَا عَدْلٌ). في الآية 123: (وَلَا يُقْبَلُ مِنْهَا عَدْلٌ وَلَا تَنْفَعُهَا شَفَاعَةٌ).',
      scholarlySource: 'محمود بن حمزة الكرماني في «البرهان في توجيه متشابه القرآن»، وبدر الدين الزركشي في «البرهان في علوم القرآن». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 2, verse: 48, note: 'ولا يقبل منها شفاعة ولا يؤخذ منها عدل (خوطب به الأسلاف الذين عولوا على شفاعة آبائهم)' },
        { surah: 2, verse: 123, note: 'ولا يقبل منها عدل ولا تنفعها شفاعة (خوطب به الأخلاف الذين عولوا على فداء أنفسهم بالأموال)' }
      ]
    },
    {
      id: 'curated_3',
      title: 'تلك أمة قد خلت: ما كانوا يعملون (البقرة 134 مقابل 141)',
      commonPhrase: 'تِلْكَ أُمَّةٌ قَدْ خَلَتْ لَهَا مَا كَسَبَتْ وَلَكُمْ مَا كَسَبْتُمْ وَلَا تُسْأَلُونَ عَمَّا كَانُوا يَعْمَلُونَ',
      category: 'exact',
      description: 'تطابق كامل في الآيتين لفظاً ومعنى لقطع التعلق بالنسب وتأكيد استقلال المسؤولية الجزائية عند كل جيل.',
      differencesSummary: 'تطابق تام بجميع الحروف والكلمات ورد في سياقين مختلفين من سورة البقرة.',
      scholarlySource: 'الخطيب الإسكافي في «درة التنزيل وغرة التأويل»، وزكريا الأنصاري في «فتح الرحمن في كشف ما يلتبس في القرآن». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 2, verse: 134, note: 'ختام وصية إبراهيم ويعقوب لبنيهم بعد بيان الملة الحنيفية' },
        { surah: 2, verse: 141, note: 'رد دعوى أن الأنبياء إبراهيم وإسماعيل وإسحاق ويعقوب والأسباط كانوا هوداً أو نصارى' }
      ]
    },
    {
      id: 'curated_4',
      title: 'السير في الأرض: ثم انظروا أم فانظروا',
      commonPhrase: 'قُلْ سِيرُوا فِي الْأَرْضِ',
      category: 'word_substitution',
      description: 'حرف العطف بين (ثم انظروا) في الأنعام بمهلة وتراخٍ، و(فانظروا) في النمل والروم والعنكبوت بالفاء للتعقيب والسرعة.',
      differencesSummary: 'الأنعام: (ثُمَّ انْظُرُوا). النمل والروم والعنكبوت: (فَانْظُرُوا).',
      scholarlySource: 'ابن الزبير الغرناطي في «ملاك التأويل»، وزكريا الأنصاري في «فتح الرحمن». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 6, verse: 11, note: 'قُلْ سِيرُوا فِي الْأَرْضِ ثُمَّ انْظُرُوا كَيْفَ كَانَ عَاقِبَةُ الْمُكَذِّبِينَ (بالتراخي للمبالغة في التفكر)' },
        { surah: 27, verse: 69, note: 'قُلْ سِيرُوا فِي الْأَرْضِ فَانْظُرُوا كَيْفَ كَانَ عَاقِبَةُ الْمُجْرِمِينَ (بالفاء للتعقيب والاتصال)' },
        { surah: 30, verse: 42, note: 'قُلْ سِيرُوا فِي الْأَرْضِ فَانْظُرُوا كَيْفَ كَانَ عَاقِبَةُ الَّذِينَ مِنْ قَبْلُ' }
      ]
    },
    {
      id: 'curated_5',
      title: 'نجاة بني إسرائيل من آل فرعون وتذبيح الأبناء',
      commonPhrase: 'وَإِذْ نَجَّيْنَاكُمْ مِنْ آلِ فِرْعَوْنَ يَسُومُونَكُمْ سُوءَ الْعَذَابِ',
      category: 'word_addition_deletion',
      description: 'المقارنة بين ألفاظ التذبيح والتقتيل وإضافة واو العطف في البقرة والأعراف وإبراهيم.',
      differencesSummary: 'البقرة: (يُذَبِّحُونَ بدون واو). إبراهيم: (وَيُذَبِّحُونَ بالواو كعذاب مستقل). الأعراف: (يُقَتِّلُونَ بصيغة التقتيل).',
      scholarlySource: 'محمود بن حمزة الكرماني في «البرهان»، وابن جماعة الكناني في «كشف المعاني في المتشابه من المثاني». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 2, verse: 49, note: 'يُذَبِّحُونَ أَبْنَاءَكُمْ (جملة حالية مفسرة لسوء العذاب)' },
        { surah: 7, verse: 141, note: 'يُقَتِّلُونَ أَبْنَاءَكُمْ (صيغة التقتيل لمطابقة مشهد المغالبة)' },
        { surah: 14, verse: 6, note: 'وَيُذَبِّحُونَ أَبْنَاءَكُمْ (بالواو العاطفة لبيان المغايرة بين العذاب والتذبيح)' }
      ]
    },
    {
      id: 'curated_6',
      title: 'فواتح أوصاف القرآن: هدى وبشرى أم هدى ورحمة',
      commonPhrase: 'هُدًى وَ',
      category: 'word_substitution',
      description: 'توجيه الاقتران بين الهدى والبشرى للمؤمنين في النمل، والهدى والرحمة للمحسنين في لقمان.',
      differencesSummary: 'النمل: هُدًى وَبُشْرَىٰ لِلْمُؤْمِنِينَ. لقمان: هُدًى وَرَحْمَةً لِلْمُحْسِنِينَ.',
      scholarlySource: 'الخطيب الإسكافي في «درة التنزيل»، وابن جماعة في «كشف المعاني». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 27, verse: 2, note: 'هُدًى وَبُشْرَىٰ لِلْمُؤْمِنِينَ (قرن بالبشرى لمناسبة البشارة في مطلع السورة)' },
        { surah: 31, verse: 3, note: 'هُدًى وَرَحْمَةً لِلْمُحْسِنِينَ (قرن بالرحمة لأن الإحسان يستوجب الرحمة)' }
      ]
    },
    {
      id: 'curated_7',
      title: 'معجزة العصا واليد: الأعراف مقابل الشعراء',
      commonPhrase: 'فَأَلْقَىٰ عَصَاهُ فَإِذَا هِيَ ثُعْبَانٌ مُبِينٌ',
      category: 'exact',
      description: 'تطابق كامل ومتقن بين آيتي العصا واليد البيضاء في سورتي الأعراف والشعراء في مشهد مناظرة فرعون.',
      differencesSummary: 'تطابق تام في الآيتين (الأعراف 107-108 والشعراء 32-33).',
      scholarlySource: 'ابن الزبير الغرناطي في «ملاك التأويل»، والكرماني في «البرهان». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 7, verse: 107, note: 'فَأَلْقَىٰ عَصَاهُ فَإِذَا هِيَ ثُعْبَانٌ مُبِينٌ (الأعراف)' },
        { surah: 26, verse: 32, note: 'فَأَلْقَىٰ عَصَاهُ فَإِذَا هِيَ ثُعْبَانٌ مُبِينٌ (الشعراء)' }
      ]
    },
    {
      id: 'curated_8',
      title: 'كل نفس ذائقة الموت: وفواصل الجزاء والرجوع',
      commonPhrase: 'كُلُّ نَفْسٍ ذَائِقَةُ الْمَوْتِ',
      category: 'verse_opening',
      description: 'اتفاق مطلع الآية واختلاف سياق الخاتمة بين توفية الأجور ونيل الجنة، أو الابتلاء بالشر والخير، أو المرجع والرجوع.',
      differencesSummary: 'آل عمران: توفية الأجور يوم القيامة. الأنبياء: الابتلاء بالشر والخير فتنة. العنكبوت: ثم إلينا ترجعون.',
      scholarlySource: 'الكرماني في «البرهان»، وزكريا الأنصاري في «فتح الرحمن». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 3, verse: 185, note: 'وَإِنَّمَا تُوَفَّوْنَ أُجُورَكُمْ يَوْمَ الْقِيَامَةِ (مناسبة سياق الغزو والإنفاق)' },
        { surah: 21, verse: 35, note: 'وَنَبْلُوكُمْ بِالشَّرِّ وَالْخَيْرِ فِتْنَةً ۖ وَإِلَيْنَا تُرْجَعُونَ (مناسبة سياق التكليف والصبر)' },
        { surah: 29, verse: 57, note: 'ثُمَّ إِلَيْنَا تُرْجَعُونَ (ترغيب للمستضعفين المهاجرين في هجر ديار الكفر)' }
      ]
    },
    {
      id: 'curated_9',
      title: 'أفلا تعقلون: فواصل الحث على التدبر',
      commonPhrase: 'أَفَلَا تَعْقِلُونَ',
      category: 'verse_ending',
      description: 'فواصل آيات متكررة تختم بالحث على التعقل، وتمييز مواضعها عن (أفلا تتفكرون) و(أفلا تذكرون).',
      differencesSummary: 'خاتمة مشتركة متطابقة لفظياً وردت في مواضع متعددة بمواجهة التناقض العقلي وسوء التدبير.',
      scholarlySource: 'بدر الدين الزركشي في «البرهان في علوم القرآن»، وجلال الدين السيوطي في «معترك الأقران في إعجاز القرآن». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 2, verse: 44, note: 'أَتَأْمُرُونَ النَّاسَ بِالْبِرِّ وَتَنْسَوْنَ أَنْفُسَكُمْ وَأَنْتُمْ تَتْلُونَ الْكِتَابَ ۚ أَفَلَا تَعْقِلُونَ' },
        { surah: 3, verse: 65, note: 'يَا أَهْلَ الْكِتَابِ لِمَ تُحَاجُّونَ فِي إِبْرَاهِيمَ ... أَفَلَا تَعْقِلُونَ' },
        { surah: 7, verse: 169, note: 'وَالدَّارُ الْآخِرَةُ خَيْرٌ لِلَّذِينَ يَتَّقُونَ ۗ أَفَلَا تَعْقِلُونَ' },
        { surah: 12, verse: 109, note: 'وَلَدَارُ الْآخِرَةِ خَيْرٌ لِلَّذِينَ اتَّقَوْا ۗ أَفَلَا تَعْقِلُونَ' }
      ]
    },
    {
      id: 'curated_10',
      title: 'قول الملائكة لإبراهيم: لا تخف أم لا توجل',
      commonPhrase: 'قَالُوا لَا',
      category: 'word_substitution',
      description: 'تبديل اللفظ بين (لا تخف) في هود والعنكبوت والذاريات و(لا توجل) في سورة الحجر عند بشارة إبراهيم.',
      differencesSummary: 'في هود والذاريات: قَالُوا لَا تَخَفْ. وفي الحجر: قَالُوا لَا تَوْجَلْ إِنَّا نُبَشِّرُكَ بِغُلَامٍ عَلِيمٍ.',
      scholarlySource: 'الخطيب الإسكافي في «درة التنزيل»، وابن الزبير الغرناطي في «ملاك التأويل». [مستوى التوثيق: مرجع تراثي غير مقابل مباشرة بطبعة محلية]',
      documentationLevel: 'classical_uncollated',
      locations: [
        { surah: 11, verse: 70, note: 'قَالُوا لَا تَخَفْ إِنَّا أُرْسِلْنَا إِلَىٰ قَوْمِ لُوطٍ (هود: الخوف لما لم تصل أيديهم للعجل)' },
        { surah: 15, verse: 53, note: 'قَالُوا لَا تَوْجَلْ إِنَّا نُبَشِّرُكَ بِغُلَامٍ عَلِيمٍ (الحجر: الوجل فزع مع رجاء البشارة)' },
        { surah: 51, verse: 28, note: 'فَأَوْجَسَ مِنْهُمْ خِيفَةً ۖ قَالُوا لَا تَخَفْ (الذاريات)' }
      ]
    }
  ];

  const result: MutashabihatGroup[] = [];

  for (const def of curatedDefs) {
    const validLocations: QuranLocation[] = [];
    const surahSet = new Set<number>();

    for (const loc of def.locations) {
      const qLoc = createQuranLocation(corpus, loc.surah, loc.verse, loc.note, true);
      if (qLoc) {
        validLocations.push(qLoc);
        surahSet.add(loc.surah);
      }
    }

    if (validLocations.length >= 2) {
      result.push({
        id: def.id,
        title: def.title,
        commonPhrase: def.commonPhrase,
        category: def.category,
        source: 'user', // Treat curated scholarly groups as approved baseline
        isApproved: true,
        description: def.description,
        differencesSummary: def.differencesSummary,
        scholarlySource: def.scholarlySource,
        documentationLevel: def.documentationLevel,
        occurrences: validLocations,
        surahs: Array.from(surahSet).sort((a, b) => a - b),
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
      });
    }
  }

  return result;
}

/**
 * Arabic functional particles, prepositions, and stop-words.
 * Excluded from serving as the primary drivers of content-word order variations.
 */
export const FUNCTIONAL_PARTICLES = new Set([
  'علي', 'على', 'في', 'من', 'عن', 'الي', 'إلى', 'مع', 'بين', 'لدى', 'عند',
  'ان', 'أن', 'إن', 'بان', 'لان', 'ما', 'لا', 'لم', 'لن', 'لو', 'كي', 'فلا', 'ولا', 'بلا', 'الا', 'إلا',
  'هو', 'هي', 'هم', 'هن', 'هما', 'انت', 'انا', 'نحن', 'تلك', 'هذا', 'هذه', 'ذلك', 'ذلكم',
  'ثم', 'او', 'أو', 'ام', 'أم', 'بل', 'حتى', 'حتي', 'اذا', 'إذا', 'اذ', 'إذ',
  'كل', 'قد', 'غير', 'سوى', 'كان', 'كانوا', 'يكون', 'تكون', 'قال', 'قالوا', 'قل',
  'الذين', 'الذي', 'التي', 'اوليك', 'أولئك', 'انه', 'انها', 'انهم', 'به', 'بها', 'بهم', 'فيه', 'فيها', 'فيهم',
  'منه', 'منها', 'منهم', 'عليهم', 'عليه', 'عليها', 'اليكم', 'اليهم', 'اليه', 'اليها'
]);

/**
 * Known closed-class coordinated particles and pronouns in the Quran
 * where leading و/ف is unambiguously a coordinating conjunction.
 * (Notice: 'وهن' is deliberately excluded because in the Quran it is the past verb وَهَنَ: مريم 4، آل عمران 146).
 */
export const COORDINATED_PARTICLES = new Set([
  'والذين', 'فالذين', 'والذي', 'فالذي', 'والتي', 'فالتي',
  'وهو', 'فهو', 'وهي', 'فهي', 'وهم', 'فهم',
  'وانتم', 'فانتم', 'وأنتم', 'فأنتم',
  'وانا', 'فانا', 'وأنا', 'فأنا',
  'ونحن', 'فنحن',
  'وان', 'فان', 'وإن', 'فإن', 'وأن', 'فأن',
  'واذا', 'فاذا', 'وإذا', 'فإذا',
  'واذ', 'فاذ', 'وإذ', 'فإذ',
  'وانما', 'فانما', 'وإنما', 'فإنما', 'وأنما', 'فأنما',
  'واما', 'فاما', 'وأما', 'فأما', 'وإما', 'فإما',
  'وكان', 'فكان', 'وكانوا', 'فكانوا',
  'ولا', 'فلا', 'وما', 'فما', 'ولن', 'فلن'
]);

/**
 * Words with radical Waw or Fa that must NEVER have their initial letter stripped:
 * - Root ولد (والد، والدة، والده، والدي، والدين، الوالدين، لوالديه): Waw is radical!
 * - Root وهن (وهن): Waw is radical!
 * - Radical Fa (فواكه، فاسق، فتنة، فاطر، فالق، فرعون): Fa is radical!
 * - Radical Waw (وجوه، ودود، وقود، وعيد، وراءكم، واد، وعد، وزن، وتر): Waw is radical!
 */
export const RADICAL_WAW_FA_STEMS = new Set([
  'والد', 'والدة', 'والده', 'والدي', 'والدين', 'الوالدين', 'لوالديه', 'والدك', 'والديك', 'والدتي',
  'وهن',
  'فواكه', 'فواكهه', 'فاسق', 'فاسقين', 'فاسقون', 'فتنة', 'فتنتهم', 'فاطر', 'فالق', 'فرعون',
  'وجوه', 'وجوههم', 'ودود', 'وقود', 'وقودها', 'وعيد', 'وراءكم', 'وراءهم', 'وراء', 'واد', 'وادي', 'وعد', 'وزن', 'وتر'
]);

/**
 * Non-dual nouns ending in 'ان' (Radical / Broken Plural / Singulars):
 * Must NOT be misidentified as nominative duals.
 */
export const NON_DUAL_AAN_NOUNS = new Set([
  'انسان', 'إنسان', 'سلطان', 'برهان', 'فرقان', 'ميزان', 'قرآن', 'رضوان', 'سبحان', 
  'شيطان', 'طوفان', 'خسران', 'عمران', 'لقمان', 'سليمان', 'هامان', 'بنيان', 'فتيان', 
  'اخوان', 'إخوان', 'صنوان', 'قنوان', 'عدوان', 'ثعبان', 'حسبان', 'رجحان', 'فرسان'
]);

/**
 * Broken plurals ending in 'ين' that must NEVER be stripped as sound plurals:
 */
export const BROKEN_PLURALS_IN_YEEN = new Set([
  'مساكين', 'المساكين', 'شياطين', 'الشياطين', 'سلاطين', 'السلاطين', 'دواوين'
]);

/**
 * Decade numerals (ألفاظ العقود) ملحقة بجمع المذكر السالم ولا يجوز تجريدها:
 */
export const DECADE_NUMERALS = new Set([
  'عشرون', 'عشرين', 'العشرون', 'العشرين',
  'ثلثون', 'ثلثين', 'ثلاثون', 'ثلاثين',
  'اربعون', 'اربعين', 'أربعون', 'أربعين',
  'خمسون', 'خمسين',
  'ستون', 'ستين',
  'سبعون', 'سبعين',
  'ثمانون', 'ثمانين',
  'تسعون', 'تسعين'
]);

/**
 * Singular nouns & proper names ending in radical nun:
 */
export const PROTECTED_SINGULARS = new Set([
  'مسكين', 'سجين', 'عليين', 'قرين', 'يمين', 'مبين', 'مهين', 'حصين', 'متين', 'دفين',
  'طين', 'حين', 'دون', 'هون', 'هارون', 'فرعون', 'قارون', 'هامان', 'غسلين', 'يقطين', 'حنين',
  'يتبين', 'يستبين', 'تبين', 'استبين'
]);

/**
 * Canonical unvocalized dual stems whose oblique (-ين) or short (<5-char -ان) surface form
 * cannot be structurally disambiguated from plural -ين or non-dual nouns without lexical knowledge.
 * Definite (الـ), prepositional ([بلك]ال? / للـ), and initial-hamza variants are resolved by rule
 * in `detectQuranicDual` rather than duplicated here.
 */
export const KNOWN_DUAL_STEMS = new Set([
  'بحرين', 'مغربين', 'رجلين', 'عينين', 'زوجين', 'طرفين', 'فئتين', 'جنتين', 'قريتين',
  'ابنين', 'ابنتين', 'شفتين', 'نجدين', 'يدين', 'يدان', 'قدمين', 'والدين', 'مرتين',
  'كرتين', 'طائفتين', 'فريقين', 'حسنيين', 'اختين', 'انثيين', 'اجلين', 'سدين', 'صدفين',
  'قرنين', 'ثقلين', 'مئتين', 'مائتين', 'الفين', 'شهيدين', 'حولين', 'شهرين', 'عامين',
  'يومين', 'ضعفين', 'كفلين', 'غلامين', 'يتيمين', 'بشرين', 'امراتين', 'هاتين', 'هذان',
  'هذين', 'ايتين', 'قوسين', 'كعبين', 'حزبين', 'قلبين', 'دائبين', 'عبدين',
  'المشرقين', 'الذكرين'
]);

function normalizeDualLookupKey(s: string): string {
  return s
    .replace(/^ء(?=ال)/, '')
    .replace(/^ءا/, 'ا')
    .replace(/^[أإآء]/, 'ا')
    .replace(/[أإآ]/g, 'ا');
}

function matchesCanonicalDualStem(stripped: string): boolean {
  const norm = normalizeDualLookupKey(stripped);
  let defNormalized = norm;
  if (defNormalized.startsWith('لل') && defNormalized.length >= 6) {
    defNormalized = 'ال' + defNormalized.slice(2);
  } else if (/^[بلك]ال/.test(defNormalized) && defNormalized.length >= 7) {
    defNormalized = defNormalized.slice(1);
  }

  const candidates = [defNormalized];
  if (defNormalized.startsWith('ال') && defNormalized.length >= 6) {
    candidates.push(defNormalized.slice(2));
  } else if (/^[بلك]/.test(defNormalized) && defNormalized.length >= 6) {
    candidates.push(defNormalized.slice(1));
  }

  for (const c of candidates) {
    if (KNOWN_DUAL_STEMS.has(c)) {
      // Keep definite-only entries strict so indefinite مُشْرِقِينَ stays plural
      if (c === 'المشرقين' && defNormalized !== 'المشرقين') continue;
      return true;
    }
  }
  return false;
}

export interface DualDetectionResult {
  isDual: boolean;
  dualType: 'nominative_aan' | 'oblique_ayn' | 'construct_aa' | 'construct_ay' | 'numeral' | 'pronoun' | 'none';
  confidence: MorphologicalConfidence;
  stem?: string;
  notes?: string;
}

/**
 * Systematic Dual Detection Engine for Quranic tokens
 */
export function detectQuranicDual(w: string, rawWord?: string): DualDetectionResult {
  if (!w) return { isDual: false, dualType: 'none', confidence: 'unmodified' };
  const stripped = stripCoordinationPrefix(w, rawWord);

  // 1. Dual numerals and pronouns
  if (stripped === 'اثنين' || stripped === 'اثنتين' || stripped === 'الاثنين' || stripped === 'الاثنتين' ||
      stripped === 'اثنان' || stripped === 'اثنتان' || stripped === 'الاثنان' || stripped === 'الاثنتان') {
    return { isDual: true, dualType: 'numeral', confidence: 'confident', stem: stripped, notes: 'اسم عدد ملحق بالمثنى' };
  }
  if (stripped === 'كلاهما' || stripped === 'كلتاهما' || stripped === 'كليهما' || stripped === 'كلتيهما') {
    return { isDual: true, dualType: 'pronoun', confidence: 'confident', stem: stripped, notes: 'اسم ملحق بالمثنى مضاف إلى ضمير' };
  }

  const vocalizedSource = (rawWord || w)
    .replace(/[\u06D6-\u06DC\u06DE-\u06ED\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .trim();
  const isExplicitPluralYeen = /\u0650\u064A\u0646[\u064E\u064F\u0650]?$/.test(vocalizedSource);

  // 2. Canonical dual lookup with rule-based prefix & hamza normalization (never override explicit vocalized ـِينَ plural)
  if (matchesCanonicalDualStem(stripped) && !isExplicitPluralYeen) {
    const isNom = stripped.endsWith('ان') || stripped.endsWith('ا');
    return { 
      isDual: true, 
      dualType: isNom ? 'nominative_aan' : 'oblique_ayn', 
      confidence: 'confident', 
      stem: stripped, 
      notes: isNom ? 'مثنى مرفوع بالألف' : 'مثنى منصوب أو مجرور بالياء' 
    };
  }

  // 3. Construct duals (المثنى المضاف: يدا، طرفي، عيني، يديه)
  if (stripped === 'يدا' || stripped === 'عينا' || stripped === 'طرفا' || stripped === 'جناحا') {
    return { isDual: true, dualType: 'construct_aa', confidence: 'confident', stem: stripped, notes: 'مثنى مضاف مرفوع حذفت نونه للإضافة' };
  }
  if (stripped === 'يدي' || stripped === 'عيني' || stripped === 'طرفي' || stripped === 'ابني' || stripped === 'جنتي') {
    return { isDual: true, dualType: 'construct_ay', confidence: 'confident', stem: stripped, notes: 'مثنى مضاف منصوب أو مجرور حذفت نونه للإضافة' };
  }
  if (stripped === 'يديه' || stripped === 'عينيه' || stripped === 'طرفيه' || stripped === 'ولديه' || stripped === 'صاحبيه') {
    return { isDual: true, dualType: 'construct_ay', confidence: 'confident', stem: stripped, notes: 'مثنى مضاف إلى ضمير الغيبة حذفت نونه' };
  }

  // 4. Vocalized oblique dual (-ayni: ـَيْنِ / pausal ـَيْنْ) when raw/vocalized diacritics are available
  if (
    stripped.endsWith('ين') &&
    /\u064E\u064A\u0652?\u0646[\u0650\u0652]?$/.test(vocalizedSource) &&
    !PROTECTED_SINGULARS.has(stripped)
  ) {
    const baseWithoutPref = stripped
      .slice(0, -2)
      .replace(/^(?:ال|[بلك]ال?)/, '');
    if (baseWithoutPref.length >= 2) {
      return {
        isDual: true,
        dualType: 'oblique_ayn',
        confidence: 'confident',
        stem: stripped,
        notes: 'مثنى منصوب أو مجرور بالياء المفتوح ما قبلها المكسورة نونها'
      };
    }
  }

  // 5. Nominative Dual pattern in -aan (ان) on nouns
  if (stripped.length >= 5 && stripped.endsWith('ان') && !NON_DUAL_AAN_NOUNS.has(stripped)) {
    // Check it's not an imperfect verb
    if (!stripped.startsWith('ي') && !stripped.startsWith('ت') && !stripped.startsWith('ن')) {
      return { isDual: true, dualType: 'nominative_aan', confidence: 'heuristic', stem: stripped, notes: 'صيغة مثنى قياسية بالألف والنون' };
    }
  }

  return { isDual: false, dualType: 'none', confidence: 'unmodified' };
}

/**
 * Remove coordinating conjunction prefix (و/ف) ONLY when supported by decisive linguistic evidence.
 * - For leading Waw (و): delegates directly to `analyzeWawToken` (single source of truth).
 * - For leading Fa (ف): preserves existing conservative protection & closed-class/definite rules.
 * Never strips radical root letters (e.g. وجوه، ودود، وقود، وعيد، وراءكم، فواكه، فاسق، فتنة، فاطر، والده، الوالدين، وهن).
 */
export function stripCoordinationPrefix(w: string, rawWord?: string): string {
  if (!w) return '';

  // 1. Radical Waw and Fa protections: NEVER STRIP!
  if (RADICAL_WAW_FA_STEMS.has(w) ||
      w.startsWith('والد') ||
      w.startsWith('فالق') ||
      w.startsWith('فواكه') ||
      w.startsWith('فاسق') ||
      w.startsWith('فتنة') ||
      w.startsWith('فاطر')) {
    return w;
  }

  // 2. Leading Waw (و): unified structural analyzer (single source of truth)
  if (w.startsWith('و')) {
    const candidate = rawWord || w;
    const analysis = analyzeWawToken(candidate);
    if (analysis.wawPrefix && analysis.segments.length === 2) {
      const bodyNorm = normalizeTokenConservative(analysis.segments[1]);
      if (bodyNorm.length > 0 && !RADICAL_WAW_FA_STEMS.has(bodyNorm) && !bodyNorm.startsWith('والد')) {
        return bodyNorm;
      }
    }
    return w;
  }

  // 3. Closed-class unambiguous coordinated particles (ف)
  if (COORDINATED_PARTICLES.has(w)) {
    return w.slice(1);
  }

  // 4. Definite article preceded by Fa coordination (فالـ)
  if (w.startsWith('فال') && w.length >= 5) {
    const remainder = w.slice(1);
    if (!RADICAL_WAW_FA_STEMS.has(remainder) && !remainder.startsWith('والد')) {
      return remainder;
    }
  }

  // Conservative principle: when in doubt, do not strip!
  return w;
}

/**
 * Regularize sound masculine plural inflection cases (ون / ين) ONLY when strictly proven.
 * Preserves duals, five verbs, proper names, broken plurals, decade numerals, and radical nun words.
 */
export function stemNounToken(w: string, rawWord?: string): string {
  if (!w) return '';
  const stripped = stripCoordinationPrefix(w, rawWord);

  // 1. Dual protection: DUALS MUST NEVER BE STRIPPED TO SINGULAR!
  const dualCheck = detectQuranicDual(stripped, rawWord);
  if (dualCheck.isDual) {
    return stripped;
  }

  // 2. Proper names, numerals, broken plurals, and radical nun words: PROTECTED!
  if (PROTECTED_SINGULARS.has(stripped) || 
      DECADE_NUMERALS.has(stripped) || 
      BROKEN_PLURALS_IN_YEEN.has(stripped) ||
      stripped.endsWith('هارون') || 
      stripped.endsWith('فرعون') || 
      stripped.endsWith('قارون') ||
      stripped === 'لفرعون' || 
      stripped === 'لقارون' ||
      stripped === 'المساكين' ||
      stripped === 'الشياطين') {
    return stripped;
  }

  // 3. Verbs protection: Five verbs (الأفعال الخمسة) and imperfect verbs MUST NEVER BE STRIPPED!
  if (stripped.length >= 5 && (stripped.endsWith('ون') || stripped.endsWith('ين'))) {
    if (stripped.startsWith('ي') || stripped.startsWith('ت') || stripped.startsWith('ن')) {
      return stripped;
    }
  }

  // 4. Sound masculine plural (جمع المذكر السالم الحقيقي):
  // Require core lexical stem >= 3 chars after stripping prefix الـ and suffix ون/ين (protects العين، الدين، البين)
  if (stripped.length >= 5 && (stripped.endsWith('ون') || stripped.endsWith('ين'))) {
    const coreBody = stripped.startsWith('ال') ? stripped.slice(2, -2) : stripped.slice(0, -2);
    if (coreBody.length >= 3 && (stripped.startsWith('ال') || stripped.startsWith('م') || stripped.startsWith('ص') || stripped.startsWith('ك') || stripped.startsWith('ظ') || stripped.startsWith('خ'))) {
      return stripped.slice(0, -2);
    }
  }

  return stripped;
}

/**
 * Four-Layer Quranic Word Analysis:
 * Layer 1: raw (النص القرآني الأصلي كما ورد في المصحف)
 * Layer 2: conservative (التطبيع المحافظ المعتمد للمقارنة النصية الدقيقة)
 * Layer 3: expanded (التطبيع الموسع للاستكشاف والبحث)
 * Layer 4: morphology (التحليل الصرفي المنضبط مع درجة الثقة وأسباب القبول/الرفض)
 */
export function analyzeQuranWordToken(rawWord: string): QuranWordLayers & QuranWordAnalysis {
  const conservative = normalizeTokenConservative(rawWord);
  const expandedRes = normalizeTokenExpanded(rawWord);
  const transformations: string[] = [];
  
  let stem = conservative;
  let coordPrefix: 'و' | 'ف' | null = null;
  let coordConfidence: MorphologicalConfidence = 'unmodified';
  let pos: PartOfSpeech = 'unresolved';
  let gramNumber: GrammaticalNumber = 'unresolved';
  let pluralType: 'masculine_sound' | 'feminine_sound' | 'broken' | 'none' = 'none';
  let pluralInflection: 'ون' | 'ين' | null = null;
  let numberConfidence: MorphologicalConfidence = 'unmodified';
  let evidence = 'اللفظ على أصله دون تعديل';
  let rejectionReason: string | undefined = undefined;
  const prefixes: string[] = [];
  const suffixes: string[] = [];
  const attachedPronouns: string[] = [];

  // 1. Controlled Coordination Analysis (uses analyzeWawToken via stripCoordinationPrefix)
  const strippedCoord = stripCoordinationPrefix(conservative, rawWord);
  if (strippedCoord !== conservative) {
    coordPrefix = conservative[0] as 'و' | 'ف';
    coordConfidence = 'confident';
    stem = strippedCoord;
    prefixes.push(`حرف عطف مؤكد (${coordPrefix})`);
    transformations.push(`تجريد حرف العطف القاطع (${coordPrefix}) قبل الاسم المعرف/الأداة`);
    evidence = `تم إثبات العطف لوجود قرينة قاطعة تسبق ${strippedCoord}`;
  } else if (conservative.startsWith('و') || conservative.startsWith('ف')) {
    coordConfidence = 'ambiguous';
    rejectionReason = `تم الامتناع عن تجريد (${conservative[0]}) صيانة للأصول والحروف المعجمية أو لغياب الدليل القاطع`;
  }

  // 2. Attached Pronoun Detection (without stripping from conservative comparison token)
  const pronounSuffixes = ['هم', 'كم', 'هن', 'كن', 'نا', 'ها', 'ه', 'ك', 'ي'];
  for (const pron of pronounSuffixes) {
    if (stem.length > pron.length + 2 && stem.endsWith(pron)) {
      attachedPronouns.push(pron);
      break;
    }
  }

  // 3. Dual Detection (المثنى)
  const dualCheck = detectQuranicDual(conservative, rawWord);
  if (dualCheck.isDual) {
    pos = 'noun';
    gramNumber = 'dual';
    numberConfidence = dualCheck.confidence;
    evidence = dualCheck.notes || 'صيغة مثنى قرآنية موثقة';
    transformations.push(`حماية صيغة المثنى (${dualCheck.dualType}) من البتر أو الاختزال الخاطئ`);
  }
  // 4. Protected singulars & proper names
  else if (PROTECTED_SINGULARS.has(stem) || stem.endsWith('فرعون') || stem.endsWith('هارون') || stem.endsWith('قارون')) {
    pos = 'noun';
    gramNumber = 'singular';
    numberConfidence = 'confident';
    evidence = 'اسم علم أو مفرد مختوم بنون أصلية محمي من البتر';
    transformations.push('حماية الاسم العلم أو اللفظ ذي النون الأصلية من التجريد');
  }
  // 5. Decade numerals
  else if (DECADE_NUMERALS.has(stem)) {
    pos = 'noun';
    gramNumber = 'sound_plural';
    numberConfidence = 'confident';
    evidence = 'اسم عدد من ألفاظ العقود ملحق بجمع المذكر السالم';
    transformations.push('حماية لفظ العقد من التجريد');
  }
  // 6. Broken plurals
  else if (BROKEN_PLURALS_IN_YEEN.has(stem)) {
    pos = 'noun';
    gramNumber = 'broken_plural';
    pluralType = 'broken';
    numberConfidence = 'confident';
    evidence = 'جمع تكسير نونه أصلية محمي من التجريد';
    transformations.push('حماية جمع التكسير ذي النون الأصلية من البتر');
  }
  // 7. Imperfect five verbs
  else if (stem.length >= 5 && (stem.endsWith('ون') || stem.endsWith('ين')) && (stem.startsWith('ي') || stem.startsWith('ت') || stem.startsWith('ن'))) {
    pos = 'verb';
    gramNumber = 'sound_plural';
    numberConfidence = 'confident';
    suffixes.push(stem.endsWith('ون') ? 'واو ونون الرفع' : 'ياء ونون');
    evidence = 'فعل مضارع من الأفعال الخمسة مسند لواو الجماعة محمي من تجريد الفاعل وعلامة الرفع';
    transformations.push('حماية الفعل المضارع المسند لواو الجماعة من التجريد الخاطئ');
  }
  // 8. Sound masculine plural (core stem >= 3 chars; reject vocalized non-plural يّ/ـَيْن/ـَوْن)
  else if (
    stem.length >= 5 &&
    (stem.endsWith('ون') || stem.endsWith('ين')) &&
    (stem.startsWith('ال') || stem.startsWith('م') || stem.startsWith('ص') || stem.startsWith('ك') || stem.startsWith('ظ') || stem.startsWith('خ')) &&
    (stem.startsWith('ال') ? stem.slice(2, -2) : stem.slice(0, -2)).length >= 3 &&
    !/\u064E[\u064A\u0648]\u0652?\u0646[\u064B-\u0652]?$|\u064A\u0651[\u064B-\u0652]*\u0646[\u064B-\u0652]?$/.test(
      rawWord.replace(/[\u06D6-\u06DC\u06DE-\u06ED\u0640\uFEFF]/g, '')
    )
  ) {
    pos = 'noun';
    gramNumber = 'sound_plural';
    pluralType = 'masculine_sound';
    pluralInflection = stem.slice(-2) as 'ون' | 'ين';
    numberConfidence = 'confident';
    suffixes.push(pluralInflection === 'ون' ? 'واو ونون الجمع' : 'ياء ونون الجمع');
    stem = stem.slice(0, -2);
    evidence = `اسم جمع مذكر سالم صحيح تم توحيد علامة إعرابه (${pluralInflection})`;
    transformations.push(`توحيد علامة إعراب جمع المذكر السالم (${pluralInflection})`);
  }

  // Construct backward-compatible and 4-layer object
  return {
    raw: rawWord,
    conservative,
    expanded: expandedRes.normalized,
    normalized: conservative,
    morphology: {
      partOfSpeech: pos,
      grammaticalNumber: (gramNumber === 'dual' ? 'dual' : gramNumber === 'sound_plural' ? 'plural' : gramNumber === 'singular' ? 'singular' : 'unknown') as any,
      pluralType,
      dualType: dualCheck.dualType,
      prefixes,
      suffixes,
      attachedPronouns,
      stem,
      coordinationPrefix: coordPrefix,
      coordinationConfidence: coordConfidence,
      pluralInflection,
      numberConfidence,
      confidence: numberConfidence,
      evidence,
      rejectionReason,
      transformationsApplied: transformations
    }
  };
}

/**
 * Advanced Multi-Faceted Mutashabihat Discovery Engine
 * 
 * Supports all 7 approved similarity categories without inventing results or altering text:
 * 1. exact: تطابق تام باللفظ (العبارات المتطابقة كاملاً).
 * 2. word_substitution: إبدال واختلاف كلمة (Wildcard 1-masking: w1 w2 * w4).
 * 3. word_addition_deletion: زيادة وحذف.
 * 4. order_variation: تقديم وتأخير حقيقي (Content-word coordinate / inversion pair within distance <= 2).
 * 5. verse_opening: تشابه فواتح الآيات.
 * 6. verse_ending: فواصل متطابقة لفظياً.
 * 7. verse_ending_structural: فواصل متشابهة بنيوياً مع اختلاف اللفظة الختامية.
 * 
 * All outputs are strictly tagged source='engine' and isApproved=false.
 */
export function discoverCorpusMutashabihat(
  corpus: QuranSurahCorpus[],
  minWords = 4,
  maxWords = 6,
  maxResults = 30
): {
  groups: MutashabihatGroup[];
  totalIndexedVerses: number;
  totalCandidatesFound: number;
  statsByCategory: Record<SimilarityCategory, number>;
} {
  let totalIndexedVerses = 0;

  // 1. Exact phrase maps (for openings, middle phrases) — indexed by lexical logical body units
  const exactPhraseMap = new Map<string, Array<{ surah: number; verse: number; rawPhrase: string; pos: 'start' | 'mid' | 'end'; hasWawPrefix: boolean }>>();

  // 2. Wildcard 1-substitution map — indexed by lexical logical body units
  const wildcardMap = new Map<string, Array<{ surah: number; verse: number; rawPhrase: string; maskedWord: string }>>();

  // 3. Structural verse endings map: ending prefix of 3-4 lexical units -> occurrences with final unit
  const structuralEndingMap = new Map<string, Array<{ surah: number; verse: number; rawPhrase: string; finalWord: string; fullNormEnding: string; hasWawVarianceToken: boolean }>>();

  // 4. Order variation map: content words inverted pair signature (e.g. الجنة <-> النار)
  const orderVariationMap = new Map<string, Array<{ surah: number; verse: number; order: string; rawPhrase: string }>>();

  // Scan all verses using logical comparison units (waqf excluded, waw_prefix isolated from lexical body)
  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      totalIndexedVerses++;
      const text = ayah.textUthmani || ayah.textSimple;
      const logicalUnits = buildLogicalComparisonUnits(text);
      const bodyUnits = logicalUnits.filter(u => u.kind !== 'waw_prefix');
      if (bodyUnits.length < minWords) continue;

      const normTokens = bodyUnits.map(u => u.normalized);

      const getAuthenticPhraseSlice = (startIdx: number, endIdxExclusive: number): string => {
        const first = bodyUnits[startIdx];
        const last = bodyUnits[endIdxExclusive - 1];
        if (!first || !last) return '';
        return text.slice(first.parentStart, last.parentEnd).trim();
      };

      // A. Extract Openings (start)
      const maxLen = Math.min(bodyUnits.length, maxWords);
      for (let len = minWords; len <= maxLen; len++) {
        const normKey = normTokens.slice(0, len).join(' ');
        if (normKey.length < 8) continue;

        if (!exactPhraseMap.has(normKey)) {
          exactPhraseMap.set(normKey, []);
        }
        const list = exactPhraseMap.get(normKey)!;
        if (!list.some(item => item.surah === surah.number && item.verse === ayah.numberInSurah)) {
          list.push({
            surah: surah.number,
            verse: ayah.numberInSurah,
            rawPhrase: getAuthenticPhraseSlice(0, len),
            pos: 'start',
            hasWawPrefix: bodyUnits.slice(0, len).some(u => u.hasDetachedWaw),
          });
        }
      }

      // B. Extract Verse Endings (فواصل الآيات): analyze last 4 lexical units
      if (bodyUnits.length >= 4) {
        const end4Units = bodyUnits.slice(-4);
        const end4Norm = normTokens.slice(-4);
        const endingPrefix = end4Norm.slice(0, 3).join(' ');
        const finalWord = end4Norm[3];
        const fullNormEnding = end4Norm.join(' ');

        if (!structuralEndingMap.has(endingPrefix)) {
          structuralEndingMap.set(endingPrefix, []);
        }
        const list = structuralEndingMap.get(endingPrefix)!;
        if (!list.some(item => item.surah === surah.number && item.verse === ayah.numberInSurah)) {
          list.push({
            surah: surah.number,
            verse: ayah.numberInSurah,
            rawPhrase: getAuthenticPhraseSlice(bodyUnits.length - 4, bodyUnits.length),
            finalWord,
            fullNormEnding,
            hasWawVarianceToken: end4Units.some(u => u.hasDetachedWaw),
          });
        }
      }

      // C. Wildcard 1-substitution scanner (for opening 4-5 lexical units)
      const subWindow = Math.min(bodyUnits.length, 5);
      if (subWindow >= 4) {
        for (let maskIdx = 1; maskIdx < subWindow - 1; maskIdx++) {
          const patternParts = normTokens.slice(0, subWindow);
          const maskedWord = patternParts[maskIdx];
          patternParts[maskIdx] = '*';
          const patternKey = patternParts.join(' ');

          if (!wildcardMap.has(patternKey)) {
            wildcardMap.set(patternKey, []);
          }
          const list = wildcardMap.get(patternKey)!;
          if (!list.some(item => item.surah === surah.number && item.verse === ayah.numberInSurah)) {
            list.push({
              surah: surah.number,
              verse: ayah.numberInSurah,
              rawPhrase: getAuthenticPhraseSlice(0, subWindow),
              maskedWord,
            });
          }
        }
      }

      // D. Order variation scanner: Content-word inversion pairs (already waw-separated via analyzeWawToken)
      // Excludes functional prepositions and particles to avoid false positives (e.g. 5:32 vs 5:78)
      const contentTokens: Array<{ raw: string; norm: string; stem: string; idx: number }> = [];
      bodyUnits.forEach((unit, idx) => {
        const stem = stemNounToken(unit.normalized, unit.text);
        if (unit.normalized.length >= 3 && !FUNCTIONAL_PARTICLES.has(unit.normalized) && !FUNCTIONAL_PARTICLES.has(stem)) {
          contentTokens.push({ raw: text.slice(unit.parentStart, unit.parentEnd), norm: unit.normalized, stem, idx });
        }
      });

      for (let i = 0; i < contentTokens.length; i++) {
        for (let j = i + 1; j < Math.min(contentTokens.length, i + 3); j++) {
          const c1 = contentTokens[i];
          const c2 = contentTokens[j];
          if (c2.idx - c1.idx <= 2 && c1.stem !== c2.stem) {
            const pairKey = [c1.stem, c2.stem].sort().join('<->');
            const order = `${c1.stem}->${c2.stem}`;
            const phrase = getAuthenticPhraseSlice(c1.idx, c2.idx + 1);

            if (!orderVariationMap.has(pairKey)) {
              orderVariationMap.set(pairKey, []);
            }
            const list = orderVariationMap.get(pairKey)!;
            if (!list.some(item => item.surah === surah.number && item.verse === ayah.numberInSurah)) {
              list.push({
                surah: surah.number,
                verse: ayah.numberInSurah,
                order,
                rawPhrase: phrase,
              });
            }
          }
        }
      }
    }
  }

  const discoveredGroups: MutashabihatGroup[] = [];
  const seenSignatures = new Set<string>();
  const statsByCategory: Record<SimilarityCategory, number> = {
    exact: 0,
    word_substitution: 0,
    word_addition_deletion: 0,
    order_variation: 0,
    verse_opening: 0,
    verse_ending: 0,
    verse_ending_structural: 0,
    unclassified: 0
  };

  let totalCandidates = 0;

  // 1. Process Order Variations (تقديم وتأخير حقيقي مع استبعاد الحروف الزائدة)
  orderVariationMap.forEach((list, pairKey) => {
    const distinctOrders = new Set(list.map(l => l.order));
    if (distinctOrders.size >= 2 && list.length <= 8) {
      totalCandidates++;
      const sig = list.map(o => `${o.surah}:${o.verse}`).sort().join('|');
      if (seenSignatures.has(sig)) return;
      seenSignatures.add(sig);

      const validLocations: QuranLocation[] = [];
      const surahSet = new Set<number>();
      for (const item of list) {
        const loc = createQuranLocation(corpus, item.surah, item.verse, undefined, false);
        if (loc) {
          validLocations.push(loc);
          surahSet.add(item.surah);
        }
      }

      if (validLocations.length >= 2 && statsByCategory.order_variation < 6 && discoveredGroups.length < maxResults) {
        const [stemA, stemB] = pairKey.split('<->');
        discoveredGroups.push({
          id: `engine_ord_${discoveredGroups.length + 1}`,
          title: `تقديم وتأخير: «${list[0].rawPhrase}»`,
          commonPhrase: list[0].rawPhrase,
          category: 'order_variation',
          source: 'engine',
          isApproved: false,
          description: `اكتشف المحرك تبادل رتبة وترتيب الكلمتين («${stemA}» و«${stemB}») بين المواضع في سياقات تركيبية متقاربة.`,
          differencesSummary: `اختلاف في ترتيب اللفظتين: موضع بتقديم «${stemA}» على «${stemB}» وموضع آخر بتأخيرها.`,
          occurrences: validLocations,
          surahs: Array.from(surahSet).sort((a, b) => a - b),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        statsByCategory.order_variation++;
      }
    }
  });

  // 2. Process Verse Endings: Distinguish Exact vs Structural
  structuralEndingMap.forEach((list, prefix) => {
    if (list.length < 2 || list.length > 15) return;

    const distinctFinals = new Set(list.map(l => l.finalWord));
    const isStructural = distinctFinals.size >= 2;
    const cat: SimilarityCategory = isStructural ? 'verse_ending_structural' : 'verse_ending';

    if (isStructural ? statsByCategory.verse_ending_structural >= 6 : statsByCategory.verse_ending >= 5) {
      return;
    }

    totalCandidates++;
    const sig = list.map(o => `${o.surah}:${o.verse}`).sort().join('|');
    if (seenSignatures.has(sig)) return;
    seenSignatures.add(sig);

    const validLocations: QuranLocation[] = [];
    const surahSet = new Set<number>();
    for (const item of list) {
      const loc = createQuranLocation(corpus, item.surah, item.verse, undefined, false);
      if (loc) {
        validLocations.push(loc);
        surahSet.add(item.surah);
      }
    }

    if (validLocations.length >= 2 && discoveredGroups.length < maxResults) {
      const title = isStructural
        ? `فاصلة بنيوية: «...${list[0].rawPhrase}»`
        : `فاصلة متطابقة: «${list[0].rawPhrase}»`;

      const desc = isStructural
        ? `تشابه بنيوي في سياق ختام الآية مع اختلاف اللفظة الفاصلة الأخيرة (${Array.from(distinctFinals).slice(0, 4).join(' / ')}).`
        : `تطابق لفظي تام في خواتيم وفواصل الآيات الكريمة.`;

      discoveredGroups.push({
        id: `engine_ending_${discoveredGroups.length + 1}`,
        title,
        commonPhrase: list[0].rawPhrase,
        category: cat,
        source: 'engine',
        isApproved: false,
        description: desc,
        differencesSummary: isStructural
          ? `صيغة ختامية مشتركة مسبوقة بـ «${prefix}» تتمايز في المفردة الخاتمة.`
          : 'تطابق تام في فاصلة الآية.',
        occurrences: validLocations,
        surahs: Array.from(surahSet).sort((a, b) => a - b),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      statsByCategory[cat]++;
    }
  });

  // 3. Process Wildcard Substitutions (اختلاف كلمة واحدة في صدر الآية)
  wildcardMap.forEach((list, pattern) => {
    if (list.length >= 2 && list.length <= 10) {
      const distinctMasked = new Set(list.map(l => l.maskedWord));
      if (distinctMasked.size >= 2) {
        totalCandidates++;
        const sig = list.map(o => `${o.surah}:${o.verse}`).sort().join('|');
        if (seenSignatures.has(sig)) return;
        seenSignatures.add(sig);

        const validLocations: QuranLocation[] = [];
        const surahSet = new Set<number>();
        for (const item of list) {
          const loc = createQuranLocation(corpus, item.surah, item.verse, undefined, false);
          if (loc) {
            validLocations.push(loc);
            surahSet.add(item.surah);
          }
        }

        if (validLocations.length >= 2 && statsByCategory.word_substitution < 6 && discoveredGroups.length < maxResults) {
          discoveredGroups.push({
            id: `engine_sub_${discoveredGroups.length + 1}`,
            title: `إبدال واختلاف كلمة: «${pattern}»`,
            commonPhrase: list[0].rawPhrase,
            category: 'word_substitution',
            source: 'engine',
            isApproved: false,
            description: `اكتشف المحرك تطابق العبارة مع اختلاف كلمة في الموضع (${Array.from(distinctMasked).join(' مقابل ')}).`,
            differencesSummary: `اختلاف في موضع الكلمة الوسطى: «${Array.from(distinctMasked).join('» مقابل «')}».`,
            occurrences: validLocations,
            surahs: Array.from(surahSet).sort((a, b) => a - b),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          statsByCategory.word_substitution++;
        }
      }
    }
  });

  // 4. Process Exact Openings
  const exactCandidates: Array<{ key: string; list: Array<{ surah: number; verse: number; rawPhrase: string; pos: 'start' | 'mid' | 'end'; hasWawPrefix: boolean }> }> = [];
  exactPhraseMap.forEach((list, key) => {
    if (list.length >= 2 && list.length <= 12) {
      exactCandidates.push({ key, list });
    }
  });

  exactCandidates.sort((a, b) => {
    const lenA = a.key.split(' ').length;
    const lenB = b.key.split(' ').length;
    if (lenB !== lenA) return lenB - lenA;
    return b.list.length - a.list.length;
  });

  for (const cand of exactCandidates) {
    if (discoveredGroups.length >= maxResults) break;
    totalCandidates++;

    const sig = cand.list.map(o => `${o.surah}:${o.verse}`).sort().join('|');
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    const validLocations: QuranLocation[] = [];
    const surahSet = new Set<number>();
    for (const item of cand.list) {
      const loc = createQuranLocation(corpus, item.surah, item.verse, undefined, false);
      if (loc) {
        validLocations.push(loc);
        surahSet.add(item.surah);
      }
    }

    if (validLocations.length >= 2) {
      const pos = cand.list[0].pos;
      const cat: SimilarityCategory = pos === 'start' ? 'verse_opening' : 'exact';
      const hasWawVariance =
        cand.list.some(item => item.hasWawPrefix) &&
        cand.list.some(item => !item.hasWawPrefix);

      if (cat === 'verse_opening' && statsByCategory.verse_opening >= 6) continue;
      if (cat === 'exact' && statsByCategory.exact >= 5) continue;

      discoveredGroups.push({
        id: `engine_exact_${discoveredGroups.length + 1}`,
        title: `${pos === 'start' ? 'تشابه مطلع' : 'تطابق عبارة'}: «${cand.list[0].rawPhrase}»`,
        commonPhrase: cand.list[0].rawPhrase,
        category: cat,
        source: 'engine',
        isApproved: false,
        description: hasWawVariance
          ? `اكتشف المحرك تطابقاً في جسم الألفاظ في ${validLocations.length} مواضع عبر ${surahSet.size} سور (مع اختلاف الواو البادئة).`
          : `اكتشف المحرك تطابقاً لفظياً في ${validLocations.length} مواضع عبر ${surahSet.size} سور.`,
        differencesSummary: hasWawVariance
          ? 'تطابق في جسم الكلمات مع زيادة/حذف الواو البادئة المفصولة في بعض المواضع.'
          : pos === 'start'
            ? 'تطابق فواتح الآيات مع استمرار السياق بمفردات مختلفة.'
            : 'تطابق تام في نص العبارة.',
        occurrences: validLocations,
        surahs: Array.from(surahSet).sort((a, b) => a - b),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      statsByCategory[cat]++;
    }
  }

  return {
    groups: discoveredGroups,
    totalIndexedVerses,
    totalCandidatesFound: totalCandidates,
    statsByCategory
  };
}
