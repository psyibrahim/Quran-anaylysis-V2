import { normalizeWordLayers } from '../utils/mushafDiff/normalization';
import { FarshCatalogEntry } from '../utils/mushafDiff/types';

export interface IndexedFarshEntry extends FarshCatalogEntry {
  normalizedKufiL2: string;
  normalizedMadaniL2: string;
}

/**
 * Curated, scholarly-verified catalog of Farsh al-Huruf & Codex variants (Hafs 'an 'Asim vs. Warsh 'an Nafi').
 * Any difference NOT strictly verified in this catalog (or in the verified non-06EC Usul rules)
 * remains classified transparently as `candidate` or `unresolved` and NEVER receives `canonical_qiraah`.
 */
const RAW_FARSH_CATALOG: FarshCatalogEntry[] = [
  {
    id: 'FARSH_001_004_MALIK',
    surah: 1,
    ayahKufi: 4,
    ayahMadani: 3,
    kufiForm: 'مَٰلِكِ',
    madaniForm: 'مَلِكِ',
    qiraahType: 'farsh_rasm_reading',
    secondaryCategory: 'rasm_orthography',
    daggerAlifTiedToQiraah: true,
    scholarlyRef: 'الشاطبية: باب أم القرآن (ومالك يوم الدين راويه ناصر)',
    ruleDescriptionAr: 'قراءة عاصم (حفص) {مَٰلِكِ} بإثبات الألف الخنجرية، وقراءة نافع (ورش) {مَلِكِ} بحذفها.',
    status: 'verified',
  },
  {
    id: 'FARSH_002_009_YUKHADIUUN',
    surah: 2,
    ayahKufi: 9,
    ayahMadani: 8,
    kufiForm: 'يَخْدَعُونَ',
    madaniForm: 'يُخَٰدِعُونَ',
    qiraahType: 'farsh_rasm_reading',
    secondaryCategory: 'rasm_orthography',
    daggerAlifTiedToQiraah: true,
    scholarlyRef: 'الشاطبية: فرش سورة البقرة (وما يخدعون الفتح من قبل ساكن)',
    ruleDescriptionAr: 'قراءة حفص في الموضع الثاني {وَمَا يَخْدَعُونَ} بفتح الياء وسكون الخاء، وقراءة ورش {وَمَا يُخَٰدِعُونَ} بضم الياء وألف خنجرية.',
    status: 'verified',
  },
  {
    id: 'FARSH_002_010_YAKDHIBUUN',
    surah: 2,
    ayahKufi: 10,
    ayahMadani: 9,
    kufiForm: 'يَكْذِبُونَ',
    madaniForm: 'يُكَذِّبُونَ',
    qiraahType: 'farsh_harakah',
    secondaryCategory: 'diacritic_diff',
    scholarlyRef: 'الشاطبية: فرش سورة البقرة (ويكذبون بتخفيف الكوفيين)',
    ruleDescriptionAr: 'قراءة حفص {يَكْذِبُونَ} بالتخفيف من كَذَبَ، وقراءة ورش {يُكَذِّبُونَ} بضم الياء وتشديد الذال من كَذَّبَ.',
    status: 'verified',
  },
  {
    id: 'FARSH_002_132_WASSA',
    surah: 2,
    ayahKufi: 132,
    ayahMadani: 131,
    kufiForm: 'وَوَصَّىٰ',
    madaniForm: 'وَأَوْص۪ىٰ',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'الشاطبية: فرش سورة البقرة (ووصى بها أدرى شذاً)',
    ruleDescriptionAr: 'قراءة حفص {وَوَصَّىٰ} بتشديد الصاد دون همزة، وقراءة ورش {وَأَوْصَىٰ} بهمزة مفتوحة.',
    status: 'verified',
  },
  {
    id: 'FARSH_002_259_NUNSHIZUHA',
    surah: 2,
    ayahKufi: 259,
    ayahMadani: 258,
    kufiForm: 'نُنشِزُهَا',
    madaniForm: 'نُنشِرُهَا',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'الشاطبية: فرش سورة البقرة (وكيف ننشزها بالزاي والراء)',
    ruleDescriptionAr: 'قراءة حفص {نُنشِزُهَا} بالزاي المعجمة، وقراءة ورش {نُنشِرُهَا} بالراء المهملة.',
    status: 'verified',
  },
  {
    id: 'FARSH_003_133_SARIU',
    surah: 3,
    ayahKufi: 133,
    ayahMadani: 133,
    kufiForm: 'وَسَارِعُوٓا۟',
    madaniForm: 'سَارِعُوٓاْ',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'المقنع للداني: مرسوم المصاحف العثمانية؛ فرش سورة آل عمران',
    ruleDescriptionAr: 'إثبات واو العطف في المصحف الكوفي {وَسَارِعُوا} وحذفها في المصحف المدني {سَارِعُوا}.',
    status: 'verified',
  },
  {
    id: 'FARSH_008_042_HAYYA',
    surah: 8,
    ayahKufi: 42,
    ayahMadani: 43,
    kufiForm: 'حَىَّ',
    madaniForm: 'حَيِيَ',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'الشاطبية: فرش سورة الأنفال (وحيي بالإدغام وفكه)',
    ruleDescriptionAr: 'قراءة حفص {حَىَّ} بالإدغام، وقراءة ورش {حَيِيَ} بفك الإدغام وإظهار الياءين.',
    status: 'verified',
  },
  {
    id: 'FARSH_040_026_AW_AN',
    surah: 40,
    ayahKufi: 26,
    ayahMadani: 26,
    kufiForm: 'أَوْ أَن',
    madaniForm: 'وَأَنْ',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'الشاطبية: فرش سورة غافر (وأن يظهر الفساد)',
    ruleDescriptionAr: 'قراءة حفص {أَوْ أَن} بكلمتين، وقراءة ورش {وَأَنْ} بالواو بكلمة واحدة.',
    status: 'verified',
  },
  {
    id: 'FARSH_057_024_HUWA',
    surah: 57,
    ayahKufi: 24,
    ayahMadani: 23,
    kufiForm: 'هُوَ',
    madaniForm: '',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'insertion_omission',
    scholarlyRef: 'المقنع للداني: مرسوم المصاحف العثمانية؛ فرش سورة الحديد',
    ruleDescriptionAr: 'ثبوت ضمير الفصل {هُوَ} في المصحف الكوفي وسقوطه في المصحف المدني.',
    status: 'verified',
  },
  {
    id: 'FARSH_072_020_QUL_QALA',
    surah: 72,
    ayahKufi: 20,
    ayahMadani: 20,
    kufiForm: 'قُلْ',
    madaniForm: 'قَالَ',
    qiraahType: 'farsh_lexical',
    secondaryCategory: 'lexical_variant',
    scholarlyRef: 'الشاطبية: فرش سورة الجن (وقل قال إنما)',
    ruleDescriptionAr: 'قراءة حفص {قُلْ} بصيغة الأمر، وقراءة ورش {قَالَ} بصيغة الماضي.',
    status: 'verified',
  },
  // Curated candidate entries (NEVER auto-promoted to canonical_qiraah)
  {
    id: 'CAND_002_013_ALA',
    surah: 2,
    ayahKufi: 13,
    ayahMadani: 12,
    kufiForm: 'أَلَآ',
    madaniForm: 'اَ۬لَآ',
    qiraahType: 'usul_special',
    scholarlyRef: 'مرشح للمراجعة العلمية: وجود علامة U+06EC قبل حركة الهمزة في بداية الكلمة بالمدني',
    ruleDescriptionAr: 'موضع مرسوم بعلامة U+06EC قبل حركة البداية في النص المدني ({اَ۬لَآ})؛ يُبقى مرشحاً لحين التوثيق الحاسِم.',
    status: 'candidate',
  },
  {
    id: 'CAND_012_011_TAMANNA',
    surah: 12,
    ayahKufi: 11,
    ayahMadani: 11,
    kufiForm: 'تَأْمَ۫نَّا',
    madaniForm: 'تَامَ۬نَّا',
    qiraahType: 'usul_special',
    scholarlyRef: 'مرشح للمراجعة العلمية: اختلاف ترميز الإشمام/الروم مع علامة U+06EC غير الابتدائية',
    ruleDescriptionAr: 'اختلاف في تمثيل الهمز والإشمام مع وجود علامة U+06EC غير الابتدائية؛ يُصنف مرشحاً للمراجعة.',
    status: 'candidate',
  },
];

function normalizeCatalogForm(form: string): string {
  if (!form.trim()) return '';
  return form
    .trim()
    .split(/\s+/)
    .map(tok => normalizeWordLayers(tok).normalized.l2)
    .join(' ');
}

export const FARSH_CATALOG: IndexedFarshEntry[] = RAW_FARSH_CATALOG.map(entry => ({
  ...entry,
  normalizedKufiL2: normalizeCatalogForm(entry.kufiForm),
  normalizedMadaniL2: normalizeCatalogForm(entry.madaniForm),
}));

const FARSH_BY_SURAH = new Map<number, IndexedFarshEntry[]>();
for (const entry of FARSH_CATALOG) {
  const list = FARSH_BY_SURAH.get(entry.surah) || [];
  list.push(entry);
  FARSH_BY_SURAH.set(entry.surah, list);
}

/**
 * Look up a curated Farsh/Codex catalog entry by surah, ayah number, and normalized L2 forms.
 * Matches primary Kufi ayah number or paired Madani ayah number when verse shifts occur.
 */
export function findFarshCatalogEntry(
  surahNumber: number,
  kufiAyahNumber: number,
  madaniAyahNumbers: number[],
  kufiFormL2: string,
  madaniFormL2: string
): IndexedFarshEntry | undefined {
  const candidates = FARSH_BY_SURAH.get(surahNumber);
  if (!candidates) return undefined;

  const normK = kufiFormL2.trim();
  const normM = madaniFormL2.trim();

  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    if (entry.normalizedKufiL2 !== normK || entry.normalizedMadaniL2 !== normM) continue;
    if (
      entry.ayahKufi === kufiAyahNumber ||
      madaniAyahNumbers.includes(entry.ayahMadani)
    ) {
      return entry;
    }
  }
  return undefined;
}
