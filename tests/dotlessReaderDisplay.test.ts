import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  analyzeTextWithStandard,
  tokenizeOriginalQuranWords,
} from '../src/utils/statisticalStandardsEngine';
import { getSharedSearchEngine } from '../src/search/searchEngine';
import {
  findStandardsMatchesInText,
  normalizeTextForStatisticalStandard,
} from '../src/utils/standardsSearchEngine';
import { buildLayeredHighlightSpans } from '../src/search/highlightSpans';
import {
  DEFAULT_QURAN_DISPLAY_PREFS,
  QURAN_DISPLAY_STORAGE_KEYS,
  isDotlessCategoriesStandardActive,
  isRemovableTashkeelChar,
  loadQuranDisplayPreferences,
  resolveEffectiveDisplayOptions,
  saveQuranDisplayPreferences,
  toDotlessQuranText,
  transformQuranTextForDisplay,
} from '../src/utils/dotlessDisplay';

function loadSurahAyahs(
  corpusRelPath: string,
  surahNumber: number
): Array<{ numberInSurah: number; textUthmani: string }> {
  const fullPath = path.resolve(process.cwd(), corpusRelPath);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const surahs = Array.isArray(raw) ? raw : raw.surahs;
  const found = surahs.find((s: any) => s.number === surahNumber);
  assert.ok(found, `Surah ${surahNumber} must exist in ${corpusRelPath}`);
  return found.ayahs;
}

function createMockStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    keys() {
      return Array.from(store.keys());
    },
  };
}

test('1. اختيارية إزالة النقاط مع معيار الفئات غير المنقوطة: الوضع الافتراضي منقوط والتفعيل اختياري', () => {
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const rawAyah1 = fatihahHafs[0].textUthmani;

  // الوضع الافتراضي عند اختيار المعيار يكون منقوطاً (dotlessEnabled = false)
  const defaultEffective = resolveEffectiveDisplayOptions(DOTLESS_CATEGORIES_PROFILE, {
    dotlessEnabled: false,
    stripTashkeel: false,
  });
  assert.deepEqual(defaultEffective, {
    removeDots: false,
    stripTashkeel: false,
  });
  assert.equal(transformQuranTextForDisplay(rawAyah1, defaultEffective).text, rawAyah1);

  // عند تفعيل المستخدم لخيار «غير منقوط» يعمل التحويل البصري (مع النون غير منقوطة دائماً) دون مساس بالبسملة الأصلية
  const enabledEffective = resolveEffectiveDisplayOptions(DOTLESS_CATEGORIES_PROFILE, {
    dotlessEnabled: true,
    stripTashkeel: false,
  });
  assert.equal(enabledEffective.removeDots, true);
  assert.equal(
    transformQuranTextForDisplay(rawAyah1, enabledEffective).text.replace(/^\uFEFF/, ''),
    'ٮِسْمِ اللَّهِ الرَّحْمَٰںِ الرَّحِىمِ'
  );
});

test('2. إزالة تنقيط النون دائماً وسياقياً (ٮ في الأول والوسط المتصل / ں في النهاية والمنفرد) في حفص وورش', () => {
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const baqarahHafs = loadSurahAyahs('src/data/quranCorpus.json', 2);
  const qalamHafs = loadSurahAyahs('src/data/quranCorpus.json', 68);
  const baqarahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 2);
  const qalamWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 68);

  const ayah5Fatihah = fatihahHafs[4].textUthmani; // إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ
  const dotlessNoon = toDotlessQuranText(ayah5Fatihah);

  // النون غير منقوطة دائماً: الابتدائية/الوسطية ← ٮ (U+066E) والنهائية/المنفردة ← ں (U+06BA)
  assert.ok(!dotlessNoon.includes('\u0646'), 'لا تبقى أي نون منقوطة في العرض غير المنقوط');
  assert.ok(dotlessNoon.includes('ٮَعْٮُدُ'), 'النون الابتدائية المتصلة تتحول إلى ٮ متصلة');
  assert.ok(dotlessNoon.includes('ٮَسْٮَعِىںُ'), 'النون النهائية المتصلة تتحول إلى ں مع بقاء ضمتها');

  // نون وسطية ونهائية بعد حروف متصلة وغير متصلة في حفص 2:3 و 2:4
  const ayah3Baqarah = baqarahHafs[2].textUthmani;
  const dotlessBaqarah3 = toDotlessQuranText(ayah3Baqarah);
  assert.ok(!dotlessBaqarah3.includes('\u0646'));
  assert.ok(dotlessBaqarah3.includes('رَرَڡْٮَٰهُمْ'), 'النون الوسطية المتصلة (رزقناهم) تأخذ ٮ');
  assert.ok(dotlessBaqarah3.includes('ىُٮڡِڡُوںَ'), 'النون الوسطية ٮ والنون النهائية بعد حرف غير متصل ں');

  const ayah4Baqarah = baqarahHafs[3].textUthmani;
  const dotlessBaqarah4 = toDotlessQuranText(ayah4Baqarah);
  assert.ok(!dotlessBaqarah4.includes('\u0646'));
  assert.ok(dotlessBaqarah4.includes('ىُوڡِٮُوںَ'), 'يُوقِنُونَ تتحول إلى ىُوڡِٮُوںَ');
  assert.ok(dotlessBaqarah4.includes('مِں'), 'النون النهائية المتصلة بما قبلها (مِن) تتحول إلى ں');

  // سورة القلم الآية 1: نٓ منفردة (حفص وورش)
  const dotlessQalam1 = toDotlessQuranText(qalamHafs[0].textUthmani);
  assert.ok(dotlessQalam1.includes('\u06BA\u0653'), 'النون المنفردة نٓ في حفص تتحول إلى ںٓ مع بقاء المدة');
  const dotlessQalamWarsh1 = toDotlessQuranText(qalamWarsh[0].textUthmani);
  assert.ok(!dotlessQalamWarsh1.includes('\u0646'), 'لا تبقى أي نون منقوطة في ورش القلم 1');
  assert.ok(dotlessQalamWarsh1.includes('\u06BA'), 'النون المنفردة في ورش القلم 1 تتحول إلى ں');

  // التحقق من ورش البقرة 2:2-2:3 (ابتدائية/وسطية/نهائية)
  const dotlessWarshSample = toDotlessQuranText(baqarahWarsh[2].textUthmani);
  assert.ok(!dotlessWarshSample.includes('\u0646'), 'لا تبقى أي نون منقوطة في ورش البقرة 2:3');

  // نون ابتدائية ووسطية ونهائية ومنفردة بحسب اتصالها بما بعدها
  assert.equal(toDotlessQuranText('نَبَإٍ'), 'ٮَٮَاٍ');
  assert.equal(toDotlessQuranText('مِنْ'), 'مِںْ');
  assert.equal(toDotlessQuranText('أَنَا'), 'اَٮَا');
  assert.equal(toDotlessQuranText('أَنَ'), 'اَںَ');
  assert.equal(toDotlessQuranText('وَأَنْ'), 'وَاَںْ');
  assert.equal(toDotlessQuranText('ن'), 'ں');

  // خريطة DOTLESS_CATEGORIES_PROFILE الأصلية في المحرك الإحصائي لم تتعدل
  assert.equal(DOTLESS_CATEGORIES_PROFILE.mappingRules['\u0646'].targetCategoryId, 'noon');
});

test('3. إزالة التشكيل والضبط وعلامات الوقف والصفر المستدير والقائم مع حفظ العناصر البنيوية العثمانية واستعادتها كاملة', () => {
  const baqarahHafs = loadSurahAyahs('src/data/quranCorpus.json', 2);
  const arafHafs = loadSurahAyahs('src/data/quranCorpus.json', 7);
  const hudHafs = loadSurahAyahs('src/data/quranCorpus.json', 11);
  const yusufHafs = loadSurahAyahs('src/data/quranCorpus.json', 12);
  const kahfHafs = loadSurahAyahs('src/data/quranCorpus.json', 18);
  const anbiyaHafs = loadSurahAyahs('src/data/quranCorpus.json', 21);
  const fussilatHafs = loadSurahAyahs('src/data/quranCorpus.json', 41);
  const turHafs = loadSurahAyahs('src/data/quranCorpus.json', 52);

  const canonicalStrip = resolveEffectiveDisplayOptions(BASELINE_STANDARD_PROFILE, {
    dotlessEnabled: true, // يجب تجاهله لأن المعيار ليس preset_dotless_categories
    stripTashkeel: true,
  });
  assert.equal(canonicalStrip.removeDots, false);
  assert.equal(canonicalStrip.stripTashkeel, true);

  // البقرة 2:2 — إزالة علامتي الوقف المتعانقتين (ۛ) والميم السفلية (ۭ) والألف الخنجرية (ٰ) وتحويل ٱ إلى ا ومنع الفراغات المزدوجة
  const ayah2 = baqarahHafs[1].textUthmani;
  const strippedAyah2 = transformQuranTextForDisplay(ayah2, canonicalStrip).text;
  assert.equal(strippedAyah2, 'ذلك الكتب لا ريب فيه هدى للمتقين');

  // البقرة 2:9 و 2:5 — إزالة الصفر المستدير (۟) من ءَامَنُوا۟ وأُو۟لَٰٓئِكَ والمدة (ٓ) وتحويل ٱ إلى ا
  const ayah9 = baqarahHafs[8].textUthmani;
  const strippedAyah9 = transformQuranTextForDisplay(ayah9, canonicalStrip).text;
  assert.ok(strippedAyah9.includes('ءامنوا'), 'حذف الصفر المستدير ۟ فوق الألف الأخيرة في ءَامَنُوا۟');
  assert.ok(!strippedAyah9.includes('\u06DF'));

  const ayah5 = baqarahHafs[4].textUthmani;
  const strippedAyah5 = transformQuranTextForDisplay(ayah5, canonicalStrip).text;
  assert.equal(strippedAyah5, 'أولئك على هدى من ربهم وأولئك هم المفلحون', 'حذف ۟ و ۭ و ۖ و ٓ و ٰ وتحويل ٱ إلى ا دون فراغ مزدوج');

  // البقرة 2:258 — إزالة الصفر المستطيل القائم (۠) من أَنَا۠
  const ayah258 = baqarahHafs[257].textUthmani;
  const strippedAyah258 = transformQuranTextForDisplay(ayah258, canonicalStrip).text;
  assert.ok(strippedAyah258.includes('أنا '), 'حذف الصفر القائم ۠ من أَنَا۠');
  assert.ok(!strippedAyah258.includes('\u06E0'));

  // البقرة 2:31 و 2:22 و 2:17 — حذف الميم الصغيرة العلوية (ۢ) والهمزة المركبة مع كشيدتها (ـٔ) والياء الصغيرة (ۦ) والواو الصغيرة (ۥ)
  const ayah31 = baqarahHafs[30].textUthmani;
  const strippedAyah31 = transformQuranTextForDisplay(ayah31, canonicalStrip).text;
  assert.ok(strippedAyah31.includes('أنبونى'), 'حذف ميم الإقلاب ۢ والهمزة الضبطية مع كشيدتها ـٔ');
  assert.ok(!strippedAyah31.includes('\u0654') && !strippedAyah31.includes('\u0640\u0654'));
  assert.ok(strippedAyah31.includes('صدقين'));

  const ayah22 = baqarahHafs[21].textUthmani;
  const strippedAyah22 = transformQuranTextForDisplay(ayah22, canonicalStrip).text;
  assert.ok(strippedAyah22.includes('به '), 'حذف الياء الصغيرة ۦ في بهۦ عند تعطيل التشكيل');
  assert.ok(!strippedAyah22.includes('\u06E6'));

  const ayah17 = baqarahHafs[16].textUthmani;
  const strippedAyah17 = transformQuranTextForDisplay(ayah17, canonicalStrip).text;
  assert.ok(strippedAyah17.includes('حوله '), 'حذف الواو الصغيرة ۥ في حولهۥ عند تعطيل التشكيل');
  assert.ok(!strippedAyah17.includes('\u06E5'));

  // البقرة 2:245 و الطور 52:37 — علامات صغيرة ملتصقة داخل الكلمة (ۜ في يبصۜط و ۣ في المصۣيطرون)
  const ayah245 = baqarahHafs[244].textUthmani;
  assert.ok(transformQuranTextForDisplay(ayah245, canonicalStrip).text.includes('ويبصط'));
  const ayah37Tur = turHafs[36].textUthmani;
  assert.ok(transformQuranTextForDisplay(ayah37Tur, canonicalStrip).text.includes('المصيطرون'));

  // هود 11:41 و يوسف 12:11 و فصلت 41:44 — إزالة الإمالة ۪ والإشمام ۫ والتسهيل ۬
  assert.ok(transformQuranTextForDisplay(hudHafs[40].textUthmani, canonicalStrip).text.includes('مجرىها'));
  assert.ok(transformQuranTextForDisplay(yusufHafs[10].textUthmani, canonicalStrip).text.includes('تأمنا'));
  assert.ok(transformQuranTextForDisplay(fussilatHafs[43].textUthmani, canonicalStrip).text.includes('ءاعجمى'));

  // الأنبياء 21:88 — حذف النون الصغيرة (ۨ) في نُۨجِى عند تعطيل التشكيل وبقاؤها عند تفعيله
  assert.ok(transformQuranTextForDisplay(anbiyaHafs[87].textUthmani, canonicalStrip).text.includes('نجى'));
  assert.ok(transformQuranTextForDisplay(anbiyaHafs[87].textUthmani, { removeDots: false, stripTashkeel: false }).text.includes('نُۨجِى'));

  // إزالة جميع رموز الوقف والمواضع المستقلة والصغيرة: ۖ ۗ ۘ ۙ ۚ ۛ ۜ ۞ ۩
  const araf206 = arafHafs[205].textUthmani; // ينتهي بعلامة السجدة ۩
  const strippedAraf206 = transformQuranTextForDisplay(araf206, canonicalStrip).text;
  assert.ok(!strippedAraf206.includes('\u06E9') && !strippedAraf206.endsWith(' '));

  const baqarah26 = baqarahHafs[25].textUthmani; // يحتوي على ۞ و ۘ و ۖ و ۚ و ۦ
  const strippedBaqarah26 = transformQuranTextForDisplay(baqarah26, canonicalStrip).text;
  assert.ok(!/[\u06D6-\u06DC\u06DE\u06E9]/.test(strippedBaqarah26));
  assert.ok(!strippedBaqarah26.startsWith(' ') && !strippedBaqarah26.includes('  '));

  const baqarah13 = baqarahHafs[12].textUthmani; // يحتوي على قلى ۗ
  assert.ok(!transformQuranTextForDisplay(baqarah13, canonicalStrip).text.includes('\u06D7'));

  const kahf1 = kahfHafs[0].textUthmani; // يحتوي على سكت ۜ
  assert.ok(!transformQuranTextForDisplay(kahf1, canonicalStrip).text.includes('\u06DC'));

  // عند تعطيل stripTashkeel يعود النص القرآني بتشكيله وضبطه وعلاماته كاملة دون فقدان
  const restored = transformQuranTextForDisplay(ayah2, {
    removeDots: false,
    stripTashkeel: false,
  }).text;
  assert.equal(restored, ayah2);
});

test('4 & 5. مصفوفة الحالات المجمعة: غير منقوط (مع نون غير منقوطة دائماً) + بدون تشكيل في مسار واحد', () => {
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const rawBasmalah = fatihahHafs[0].textUthmani.replace(/^\uFEFF/, '');

  // الحالة أ: غير منقوط + بدون تشكيل ← النون غير منقوطة دائماً (ں)
  const dotlessNoTashkeel = transformQuranTextForDisplay(rawBasmalah, {
    removeDots: true,
    stripTashkeel: true,
  }).text;
  assert.equal(dotlessNoTashkeel, 'ٮسم الله الرحمں الرحىم');

  // الحالة ب: معيار غير الفئات غير المنقوطة يجبر removeDots=false حتى مع وجود تفضيل سابق
  const hamzaNoTashkeel = resolveEffectiveDisplayOptions(INDEPENDENT_HAMZA_PROFILE, {
    dotlessEnabled: true,
    stripTashkeel: true,
  });
  assert.equal(
    transformQuranTextForDisplay(rawBasmalah, hamzaNoTashkeel).text,
    'بسم الله الرحمن الرحيم'
  );
});

test('6 & 7. الانتقال بين المعايير الإحصائية والتنقل بين السور لا يراكم التحويلات ولا يمس البيانات الأصلية', () => {
  const surah112 = loadSurahAyahs('src/data/quranCorpus.json', 112);
  const ayah1Raw = surah112[0].textUthmani;
  const snapshot = String(ayah1Raw);

  const nonDotlessProfiles = [
    BASELINE_STANDARD_PROFILE,
    INDEPENDENT_HAMZA_PROFILE,
    HAMZA_BY_SEAT_PROFILE,
    INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
    COMPOUND_LAAM_ALIF_PROFILE,
    UNIFIED_ALIF_FAMILY_PROFILE,
    ADVANCED_PHONETIC_PROFILE,
  ];

  for (const profile of nonDotlessProfiles) {
    assert.equal(isDotlessCategoriesStandardActive(profile), false);
    const eff = resolveEffectiveDisplayOptions(profile, {
      dotlessEnabled: true,
      stripTashkeel: false,
    });
    assert.equal(eff.removeDots, false);
    assert.equal(transformQuranTextForDisplay(ayah1Raw, eff).text, snapshot);
  }

  // تكرار التحويل على النص الأصلي ينتج ذات النتيجة دائماً
  const opts = { removeDots: true, stripTashkeel: true };
  const pass1 = transformQuranTextForDisplay(ayah1Raw, opts).text;
  const pass2 = transformQuranTextForDisplay(ayah1Raw, opts).text;
  assert.equal(pass1, pass2);
  assert.equal(surah112[0].textUthmani, snapshot);
});

test('8. دعم رواية ورش (المصحف المدني) مع الخيارات الثلاثة وإزالة علامات الوصل/النقل/الوقف/الضبط الصغير (ۥ ۦ ۧ ۨ) و ٕ', () => {
  const baqarahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 2);
  const fatihahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 1);
  const arafWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 7);
  const yusufWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 12);

  // الفاتحة في ورش تحتوي على علامات الوصل ۬ و ۪ وعلامات الوقف الملتصقة ۖ
  const fatihah3Stripped = transformQuranTextForDisplay(fatihahWarsh[2].textUthmani, {
    removeDots: false,
    stripTashkeel: true,
  }).text;
  assert.equal(fatihah3Stripped, 'ملك يوم الدين', 'إزالة اِ۬ و ۖ الملتصقة دون فراغات أو إسقاط حروف');

  const fatihah5Stripped = transformQuranTextForDisplay(fatihahWarsh[4].textUthmani, {
    removeDots: false,
    stripTashkeel: true,
  }).text;
  assert.equal(fatihah5Stripped, 'اهدنا الصرط المستقيم', 'إزالة ۪ من اُ۪هْدِنَا والألف الخنجرية ٰ');

  const ayahWithYehBarree = baqarahWarsh.find((a) => a.textUthmani.includes('\u06D2'));
  assert.ok(ayahWithYehBarree, 'وجود ے في ورش');

  const dotlessNoTashkeel = transformQuranTextForDisplay(ayahWithYehBarree!.textUthmani, {
    removeDots: true,
    stripTashkeel: true,
  }).text;
  assert.ok(!dotlessNoTashkeel.includes('\u06D2'), 'تحويل ے إلى ى');
  assert.ok(!dotlessNoTashkeel.includes('\u0646'), 'إزالة نقط النون في ورش');
  assert.ok(dotlessNoTashkeel.includes('ى'));

  // البقرة 2:60 في ورش — حذف الياء الصغيرة العلوية ۧ والهمزة التحتية الضبطية ٕ مع كشيدتها عند تعطيل التشكيل
  const ayah60Warsh = baqarahWarsh[59].textUthmani;
  assert.ok(ayah60Warsh.includes('\u06E7') && ayah60Warsh.includes('\u0655'));
  const warshStripped = transformQuranTextForDisplay(ayah60Warsh, {
    removeDots: true,
    stripTashkeel: true,
  }).text;
  assert.equal(warshStripped.includes('\u06E7'), false, 'إزالة علامة ۧ في ورش عند تعطيل التشكيل');
  assert.equal(warshStripped.includes('\u0655'), false, 'إزالة الهمزة التحتية الضبطية ٕ في ورش');
  assert.ok(
    transformQuranTextForDisplay(ayah60Warsh, {
      removeDots: true,
      stripTashkeel: false,
    }).text.includes('\u06E7'),
    'بقاء علامة ۧ في ورش عند تفعيل التشكيل حتى مع إزالة النقاط'
  );

  // يوسف 12:110 في ورش — حذف النون الصغيرة ۨ في فَنُۨجِے عند تعطيل التشكيل وبقاؤها عند تفعيله
  const yusuf110Warsh = yusufWarsh[109].textUthmani;
  assert.ok(
    transformQuranTextForDisplay(yusuf110Warsh, {
      removeDots: false,
      stripTashkeel: true,
    }).text.includes('فنجے')
  );
  assert.ok(
    transformQuranTextForDisplay(yusuf110Warsh, {
      removeDots: false,
      stripTashkeel: false,
    }).text.includes('فَنُۨجِے')
  );

  // الأعراف 7:206 في ورش — إزالة ۖ۩ الملتصقتين بنهاية الكلمة
  const araf206Warsh = arafWarsh[205].textUthmani;
  const araf206WarshStripped = transformQuranTextForDisplay(araf206Warsh, {
    removeDots: false,
    stripTashkeel: true,
  }).text;
  assert.ok(!araf206WarshStripped.includes('\u06D6') && !araf206WarshStripped.includes('\u06E9'));
});

test('9. دقة إحداثيات UTF-16 لتظليل البحث عند اجتماع إزالة النقاط + نون غير منقوطة + بدون تشكيل', () => {
  const baqarahHafs = loadSurahAyahs('src/data/quranCorpus.json', 2);
  const ayah5 = baqarahHafs[4].textUthmani; // أُو۟لَٰٓئِكَ عَلَىٰ هُدًۭى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ
  const targetWord = 'ٱلْمُفْلِحُونَ';
  const rawStart = ayah5.indexOf(targetWord);
  assert.ok(rawStart > ayah5.indexOf('ئ'));

  const transformed = transformQuranTextForDisplay(ayah5, {
    removeDots: true,
    stripTashkeel: true,
  });

  const mapped = transformed.mapSpan({
    rawStart,
    rawEnd: rawStart + targetWord.length,
  });

  assert.equal(
    transformed.text.slice(mapped.rawStart, mapped.rawEnd),
    'المڡلحوں',
    'تظل حدود تظليل نتائج البحث متطابقة بعد إزالة التشكيل وتحويل ٱ إلى ا وتحويل النون و ئ -> ىٔ'
  );

  // التحقق من بقاء الوحدات الإحصائية وعدد الكلمات مستقلة تماماً عن خيارات العرض
  assert.equal(
    tokenizeOriginalQuranWords(ayah5).length,
    tokenizeOriginalQuranWords(transformed.text).length
  );
  const stats = analyzeTextWithStandard(ayah5, DOTLESS_CATEGORIES_PROFILE);
  assert.ok(stats.totalUnits > 0);
});

test('10. حفظ تفضيلات العرض في التخزين المحلي وإلغاء خيار تنقيط النون نهائياً في QuranReader.tsx', () => {
  const mockStorage = createMockStorage();

  // القيم الافتراضية قبل وجود أي بيانات محفوظة
  assert.deepEqual(loadQuranDisplayPreferences(mockStorage), DEFAULT_QURAN_DISPLAY_PREFS);

  // تجاهل أي قيمة قديمة لمفتاح quran_reader_dotless_noon_mode وحذفها عند الحفظ
  mockStorage.setItem('quran_reader_dotless_noon_mode', 'dotted');
  mockStorage.setItem(QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled, 'true');
  assert.deepEqual(loadQuranDisplayPreferences(mockStorage), {
    dotlessEnabled: true,
    stripTashkeel: false,
  });

  // حفظ وتفقد الاسترجاع
  const removableStore = new Map<string, string>();
  const removableStorage = {
    getItem: (k: string) => removableStore.get(k) ?? null,
    setItem: (k: string, v: string) => { removableStore.set(k, String(v)); },
    removeItem: (k: string) => { removableStore.delete(k); },
    keys: () => Array.from(removableStore.keys()),
  };
  removableStorage.setItem('quran_reader_dotless_noon_mode', 'dotted');
  saveQuranDisplayPreferences(
    {
      dotlessEnabled: true,
      stripTashkeel: true,
    },
    removableStorage
  );

  assert.deepEqual(loadQuranDisplayPreferences(removableStorage), {
    dotlessEnabled: true,
    stripTashkeel: true,
  });
  // التأكد من حفظ الأعلام فقط وحذف المفتاح القديم دون أي نص قرآني محوّل
  assert.deepEqual(removableStorage.keys().sort(), [
    QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled,
    QURAN_DISPLAY_STORAGE_KEYS.stripTashkeel,
  ].sort());

  // فحص شيفرة QuranReader.tsx للتحقق من حذف زر تنقيط النون نهائياً وبقاء خيارات النقط والتشكيل
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  assert.ok(readerSource.includes('isDotlessStandardActive'));
  assert.ok(readerSource.includes('resolveEffectiveDisplayOptions'));
  assert.ok(readerSource.includes("label: 'منقوط'") && readerSource.includes("label: 'غير منقوط'"));
  assert.ok(!readerSource.includes('dotlessNoonMode'), 'يجب حذف حالة dotlessNoonMode نهائياً');
  assert.ok(!readerSource.includes('DotlessNoonMode'), 'يجب حذف نوع DotlessNoonMode نهائياً');
  assert.ok(!readerSource.includes("label: 'منقوطة'") && !readerSource.includes("label: 'غير منقوطة'"), 'يجب حذف زر تنقيط النون نهائياً');
  assert.ok(readerSource.includes("label: 'بالتشكيل'") && readerSource.includes("label: 'بدون تشكيل'"));
  // خيار النقط داخل كتلة {isDotlessStandardActive && (...)}، بينما خيار التشكيل خارجها دائماً
  assert.ok(readerSource.includes('{isDotlessStandardActive && ('));
  assert.ok(readerSource.includes('const isDotlessDisplayActive = effectiveDisplayOptions.removeDots;'));
  assert.ok(
    readerSource.includes('effectiveDisplayOptions.removeDots && effectiveDisplayOptions.stripTashkeel')
  );
  assert.ok(readerSource.includes("? 'font-quran-dotless-plain'"));
  assert.ok(readerSource.includes("? 'font-quran-dotless'"));
  assert.equal((readerSource.match(/\$\{quranFontModeClass\}/g) || []).length, 6);
  assert.ok(!readerSource.includes("isDotlessDisplayActive ? 'font-quran-dotless' : ''"));
});

test('11. فحص شامل لجميع آيات القرآن الكريم في حفص وورش: إزالة 100% من العلامات المصنفة وحفظ 100% من العناصر البنيوية دون فراغات شاذة', () => {
  const corpora = [
    'src/data/quranCorpus.json',
    'src/data/madani/quranCorpus_madani.json',
  ];

  const preservedStructuralChars = ['\u0621', '\u0622', '\u0623', '\u0624', '\u0625', '\u0626'];
  const expectedNonAttachedKashida: Record<string, number> = {
    'src/data/quranCorpus.json': 0,
    'src/data/madani/quranCorpus_madani.json': 3,
  };

  for (const relPath of corpora) {
    const fullPath = path.resolve(process.cwd(), relPath);
    const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const surahs = Array.isArray(raw) ? raw : raw.surahs;

    let rawStructuralCount = 0;
    let outStructuralCount = 0;
    let rawAlifPlusWaslaCount = 0;
    let outPlainAlifCount = 0;
    let rawNonHamzaKashidaCount = 0;
    let outKashidaCount = 0;

    for (const s of surahs) {
      for (const a of s.ayahs) {
        const rawText: string = a.textUthmani;
        const result = transformQuranTextForDisplay(rawText, {
          removeDots: false,
          stripTashkeel: true,
        }).text;

        assert.equal(
          result.includes('\u0670'),
          false,
          `بقيت ألف خنجرية U+0670 في ${relPath} (${s.number}:${a.numberInSurah})`
        );
        assert.equal(
          result.includes('\u0653') || result.includes('\u06E4'),
          false,
          `بقيت علامة مد في ${relPath} (${s.number}:${a.numberInSurah})`
        );
        assert.equal(
          result.includes('\u0654') || result.includes('\u0655'),
          false,
          `بقيت علامة همزة ضبطية U+0654/U+0655 في ${relPath} (${s.number}:${a.numberInSurah})`
        );
        assert.equal(
          /[\u06E5-\u06E8]/.test(result),
          false,
          `بقيت علامة ضبط صغيرة U+06E5..U+06E8 في ${relPath} (${s.number}:${a.numberInSurah})`
        );

        for (const ch of result) {
          assert.equal(
            isRemovableTashkeelChar(ch),
            false,
            `بقيت علامة قابلة للإزالة U+${ch.charCodeAt(0).toString(16)} في ${relPath} (${s.number}:${a.numberInSurah})`
          );
        }

        assert.equal(
          result.includes('  '),
          false,
          `ظهرت مسافة مزدوجة في ${relPath} (${s.number}:${a.numberInSurah})`
        );
        assert.equal(
          result.startsWith(' ') || result.endsWith(' '),
          false,
          `ظهرت مسافة طرفية شاذة في ${relPath} (${s.number}:${a.numberInSurah})`
        );

        assert.equal(
          result.includes('\u0671'),
          false,
          `بقيت ألف وصل U+0671 في ${relPath} (${s.number}:${a.numberInSurah})`
        );
        rawAlifPlusWaslaCount += (rawText.split('\u0627').length - 1) + (rawText.split('\u0671').length - 1);
        outPlainAlifCount += result.split('\u0627').length - 1;

        for (const mark of preservedStructuralChars) {
          rawStructuralCount += rawText.split(mark).length - 1;
          outStructuralCount += result.split(mark).length - 1;
        }

        // حساب الكشيدات غير المرتبطة بعلامة ضبط محذوفة (U+0654 أو U+0655 أو U+06E7)
        for (let i = 0; i < rawText.length; i++) {
          if (rawText.charCodeAt(i) === 0x0640) {
            let j = i + 1;
            while (j < rawText.length && rawText.charCodeAt(j) === 0x0640) j++;
            const next = j < rawText.length ? rawText.charCodeAt(j) : -1;
            if (next !== 0x0654 && next !== 0x0655 && next !== 0x06e7) {
              rawNonHamzaKashidaCount++;
            }
          }
        }
        outKashidaCount += result.split('\u0640').length - 1;
      }
    }

    assert.equal(
      outPlainAlifCount,
      rawAlifPlusWaslaCount,
      `تحويل 100% من ألف الوصل U+0671 إلى ألف مجردة U+0627 دون فقد أو زيادة في ${relPath}`
    );
    assert.equal(
      outStructuralCount,
      rawStructuralCount,
      `تطابق تام لعدد العناصر البنيوية والهمزات الحرفية المحفوظة في ${relPath}`
    );
    assert.equal(
      rawNonHamzaKashidaCount,
      expectedNonAttachedKashida[relPath],
      `عدد الكشيدات غير المرتبطة بعلامة ضبط محذوفة في ${relPath}`
    );
    assert.equal(
      outKashidaCount,
      rawNonHamzaKashidaCount,
      `حفظ 100% من الكشيدات غير المرتبطة بعلامات الضبط المحذوفة في ${relPath}`
    );
  }
});

test('12. إزالة الألف الخنجرية (U+0670) وعلامات المد (U+0653 و U+06E4) مع حفظ الهيكل العثماني والهمزات ودقة التظليل في حفص وورش', () => {
  const stripOnly = {
    removeDots: false,
    stripTashkeel: true,
  };

  assert.equal(isRemovableTashkeelChar('\u0670'), true, 'الألف الخنجرية U+0670 يجب تصنيفها كعلامة ضبط قابلة للإزالة');
  assert.equal(isRemovableTashkeelChar('\u0653'), true, 'المدة العلوية U+0653 يجب إزالتها');
  assert.equal(isRemovableTashkeelChar('\u06E4'), true, 'المدة العلوية الصغيرة U+06E4 يجب إزالتها');

  // التأكد من تصنيف U+0654 و U+0655 كعلامتي ضبط قابلتين للإزالة
  assert.equal(isRemovableTashkeelChar('\u0654'), true, 'علامة الهمزة الفوقية U+0654 يجب تصنيفها كعلامة ضبط قابلة للإزالة');
  assert.equal(isRemovableTashkeelChar('\u0655'), true, 'علامة الهمزة التحتية U+0655 يجب تصنيفها كعلامة ضبط قابلة للإزالة');

  // التأكد من تصنيف علامات الضبط الصغيرة U+06E5..U+06E8 كعلامات قابلة للإزالة مع التشكيل
  for (const ch of ['\u06E5', '\u06E6', '\u06E7', '\u06E8']) {
    assert.equal(isRemovableTashkeelChar(ch), true, `علامة الضبط الصغيرة U+${ch.charCodeAt(0).toString(16)} يجب تصنيفها كعلامة قابلة للإزالة`);
  }

  // التأكد من عدم المساس بالحروف والهمزات الحرفية والكشيدة المستقلة
  for (const ch of ['\u0671', '\u06D2', '\u0640', '\u0621', '\u0622', '\u0623', '\u0624', '\u0625', '\u0626']) {
    assert.equal(isRemovableTashkeelChar(ch), false, `المحرف البنيوي U+${ch.charCodeAt(0).toString(16)} يجب ألا يُحذف`);
  }

  // حالات حفص الفعلية للألف الخنجرية والمد
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const baqarahHafs = loadSurahAyahs('src/data/quranCorpus.json', 2);
  const qalamHafs = loadSurahAyahs('src/data/quranCorpus.json', 68);

  assert.equal(
    transformQuranTextForDisplay(fatihahHafs[0].textUthmani.replace(/^\uFEFF/, ''), stripOnly).text,
    'بسم الله الرحمن الرحيم'
  );
  assert.equal(
    transformQuranTextForDisplay(fatihahHafs[3].textUthmani, stripOnly).text,
    'ملك يوم الدين'
  );
  assert.equal(
    transformQuranTextForDisplay(fatihahHafs[5].textUthmani, stripOnly).text,
    'اهدنا الصرط المستقيم'
  );
  assert.equal(
    transformQuranTextForDisplay(fatihahHafs[6].textUthmani, stripOnly).text,
    'صرط الذين أنعمت عليهم غير المغضوب عليهم ولا الضالين'
  );
  assert.ok(
    transformQuranTextForDisplay(baqarahHafs[71].textUthmani, stripOnly).text.includes('فادرتم'),
    'حذف الخنجرية U+0670 والهمزة الضبطية U+0654 وتحويل ٱ إلى ا في 2:72'
  );
  assert.ok(
    transformQuranTextForDisplay(qalamHafs[0].textUthmani, stripOnly).text.startsWith('ن '),
    'حذف المدة U+0653 والوقف ۚ في نٓ ۚ'
  );

  // حالات ورش الفعلية للألف الخنجرية (بما في ذلك اٰ و ٰ۪ و يٰ و ٰ۬) والمد وعلامات الضبط
  const fatihahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 1);
  const baqarahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 2);
  const arafWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 7);

  assert.equal(
    transformQuranTextForDisplay(fatihahWarsh[0].textUthmani, stripOnly).text,
    'الحمد لله رب العلمين'
  );
  assert.equal(
    transformQuranTextForDisplay(fatihahWarsh[6].textUthmani, stripOnly).text,
    'غير المغضوب عليهم ولا الضالين'
  );
  assert.ok(
    transformQuranTextForDisplay(baqarahWarsh[5].textUthmani, stripOnly).text.includes('أبصرهم'),
    'ورش 2:6: إزالة ۪ و ٰ من أَبْصٰ۪رِهِمْ'
  );
  assert.ok(
    transformQuranTextForDisplay(baqarahWarsh[27].textUthmani, stripOnly).text.includes('فسويهن'),
    'ورش 2:28: إزالة ۪ و ٰ من فَسَوّ۪يٰهُنَّ'
  );
  assert.ok(
    transformQuranTextForDisplay(baqarahWarsh[47].textUthmani, stripOnly).text.includes('ال '),
    'ورش 2:48: إزالة ٰ من اٰلِ'
  );
  assert.ok(
    transformQuranTextForDisplay(baqarahWarsh[51].textUthmani, stripOnly).text.includes('اتينا'),
    'ورش 2:52: إزالة ٰ من اٰتَيْنَا'
  );
  assert.ok(
    transformQuranTextForDisplay(arafWarsh[121].textUthmani, stripOnly).text.includes('ءامنتم'),
    'ورش 7:122: إزالة ۬ و ٰ من ءَاٰ۬مَنتُم'
  );

  // اختبار المدة العلوية الصغيرة U+06E4 وتحويل ٱ إلى ا وخريطة الإزاحة UTF-16
  const synthetic = 'قَ\u06E4الَ ذَ\u0670لِكَ ٱل\u0653كِتَ\u0670بُ';
  const trSynthetic = transformQuranTextForDisplay(synthetic, stripOnly);
  assert.equal(trSynthetic.text, 'قال ذلك الكتب');
  const wordStart = synthetic.indexOf('ذَ\u0670لِكَ');
  const wordEnd = wordStart + 'ذَ\u0670لِكَ'.length;
  const mappedSynthetic = trSynthetic.mapSpan({ rawStart: wordStart, rawEnd: wordEnd });
  assert.equal(trSynthetic.text.slice(mappedSynthetic.rawStart, mappedSynthetic.rawEnd), 'ذلك');

  // التحقق من بقاء النص الأصلي والإحصاءات والعد دون أي تأثر
  const rawSample = baqarahHafs[1].textUthmani;
  const rawSnapshot = String(rawSample);
  const statsBefore = analyzeTextWithStandard(rawSample, BASELINE_STANDARD_PROFILE);
  const wordsBefore = tokenizeOriginalQuranWords(rawSample);
  const strippedSample = transformQuranTextForDisplay(rawSample, stripOnly);
  assert.equal(rawSample, rawSnapshot);
  assert.deepEqual(analyzeTextWithStandard(rawSample, BASELINE_STANDARD_PROFILE), statsBefore);
  assert.deepEqual(tokenizeOriginalQuranWords(rawSample), wordsBefore);
  assert.equal(strippedSample.text, 'ذلك الكتب لا ريب فيه هدى للمتقين');
  assert.equal(tokenizeOriginalQuranWords(strippedSample.text).length, wordsBefore.length);
});

test('13. حذف علامتي الهمزة الضبطيتين (U+0654 و U+0655) والكشيدات المرتبطة بهما فقط مع حفظ الحروف والهمزات الحرفية والفروق بين حفص وورش', () => {
  const stripOnly = {
    removeDots: false,
    stripTashkeel: true,
  };

  const getWord = (corpusRelPath: string, surah: number, ayah: number) =>
    transformQuranTextForDisplay(
      loadSurahAyahs(corpusRelPath, surah)[ayah - 1].textUthmani,
      stripOnly
    );

  // 1) حفص: U+0654 بعد كشيدة مفردة وبعد الألف الخنجرية U+0670
  assert.ok(getWord('src/data/quranCorpus.json', 2, 31).text.includes('أنبونى'), 'حفص 2:31: أَنۢبِـُٔونِى ← أنبونى');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 33).text.includes('يادم'), 'حفص 2:33: يَٰٓـَٔادَمُ ← يادم');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 39).text.includes('بايتنا'), 'حفص 2:39: بِـَٔايَٰتِنَآ ← بايتنا');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 65).text.includes('خسين'), 'حفص 2:65: خَٰسِـِٔينَ ← خسين');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 71).text.includes('الن'), 'حفص 2:71: ٱلْـَٰٔنَ ← الن');
  assert.ok(getWord('src/data/quranCorpus.json', 10, 51).text.includes('ءالن'), 'حفص 10:51: ءَآلْـَٰٔنَ ← ءالن');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 189).text.includes('يسلونك'), 'حفص 2:189: يَسْـَٔلُونَكَ ← يسلونك');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 72).text.includes('فادرتم'), 'حفص 2:72: فَٱدَّٰرَْٰٔتُمْ ← فادرتم');

  // 2) ورش: U+0654 بعد كشيدة مزدوجة ومفردة (بعد U+064A وبعد U+06D2)
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 30).text.includes('أنبونے'), 'ورش 2:30: أَنۢبِــُٔونِے ← أنبونے');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 32).text.includes('يادم'), 'ورش 2:32: يَٰٓــَٔادَمُ ← يادم');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 60).text.includes('بايت'), 'ورش 2:60: بِــَٔايَٰتِ ← بايت');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 32).text.includes('أنبيهم'), 'ورش 2:32: أَنۢبِيـْٔهُم ← أنبيهم');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 34).text.includes('شيتما'), 'ورش 2:34: شِيـْٔتُمَاۖ ← شيتما');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 14).text.includes('يستهزے'), 'ورش 2:14: يَسْتَهْزِےـُٔ ← يستهزے');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 35, 43).text.includes('السيے'), 'ورش 35:43: اُ۬لسَّيِّےـُٔ ← السيے');

  // 3) ورش: U+0655 و U+06E7 بعد كشيدة وبعد U+06D2 وبعد U+0648
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 60).text.includes('النبين'), 'ورش 2:60: اَ۬لنَّبِيٓـِٕۧنَ ← النبين');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 64).text.includes('خسين'), 'ورش 2:64: خَٰسِـِٕينَۖ ← خسين');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 24, 11).text.includes('امرے'), 'ورش 24:11: اِ۪مْرِےٕٖ ← امرے');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 28, 30).text.includes('شطے'), 'ورش 28:30: شَٰطِےِٕ ← شطے');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 35, 43).text.includes('السيے'), 'ورش 35:43: اَ۬لسَّيِّےِٕۖ ← السيے');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 56, 25).text.includes('اللؤلو'), 'ورش 56:25: اِ۬للُّؤْلُوِٕ ← اللؤلو');

  // 4) حفظ الكشيدات غير المرتبطة بعلامة ضبط محذوفة في ورش (3 مواضع)، وحذف الكشيدة المرتبطة بـ ۧ (5 مواضع)
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 96).text.includes('لـجبريل'), 'ورش 2:96: حفظ الكشيدة المستقلة');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 123).text.includes('إبرهـيم'), 'ورش 2:123: حفظ الكشيدة المستقلة');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 4, 18).text.includes('الـن'), 'ورش 4:18: حفظ الكشيدة المستقلة');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 25, 49).text.includes('لنحي'), 'ورش 25:49: حذف الكشيدة مع ۧ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 46, 32).text.includes('يحي'), 'ورش 46:32: حذف الكشيدة مع ۧ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 61, 14).text.includes('للحوارين'), 'ورش 61:14: حذف الكشيدة مع ۧ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 62, 2).text.includes('الامين'), 'ورش 62:2: حذف الكشيدة مع ۧ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 75, 39).text.includes('يحي'), 'ورش 75:39: حذف الكشيدة مع ۧ');

  // 5) حفظ الهمزة المستقلة (ء) والحوامل المهموزة (أ إ ؤ ئ آ) وتحويل ألف الوصل (ٱ) إلى ألف مجردة (ا)
  assert.ok(getWord('src/data/quranCorpus.json', 2, 34).text.includes('لءادم'), 'حفص 2:34: حفظ ء في لِءَادَمَ');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 6).text.includes('سواء'), 'حفص 2:6: حفظ ء في سَوَآءٌ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 71).text.includes('فادرءتم'), 'ورش 2:71: حفظ ء في فَادَّٰرَٰءْتُمْ');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 67, 9).text.includes('جآءنا'), 'ورش 67:9: حفظ U+0622 دون تحويل');
  assert.ok(getWord('src/data/madani/quranCorpus_madani.json', 2, 33).text.includes('لأدم'), 'ورش 2:33: حفظ U+0623 دون تحويل');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 5).text.includes('أولئك'), 'حفص 2:5: حفظ ئ دون تحويل');
  assert.ok(getWord('src/data/quranCorpus.json', 2, 3).text.includes('يؤمنون'), 'حفص 2:3: حفظ ؤ دون تحويل');
  assert.ok(getWord('src/data/quranCorpus.json', 1, 5).text.includes('إياك'), 'حفص 1:5: حفظ إ دون تحويل');
  assert.ok(getWord('src/data/quranCorpus.json', 1, 1).text.includes('الله'), 'حفص 1:1: تحويل ألف الوصل ٱ إلى ا');
  assert.equal(getWord('src/data/quranCorpus.json', 1, 1).text.includes('\u0671'), false, 'خلو حفص 1:1 من ٱ عند تعطيل التشكيل');

  // 6) دقة خريطة الإزاحة UTF-16 لتظليل كلمات تحوي كشيدة مفردة أو مزدوجة مع U+0654/U+0655
  const samples: Array<{ raw: string; token: string; expected: string }> = [
    { raw: 'وَقَالَ أَنۢبِــُٔونِے بِأَسْمَآءِ', token: 'أَنۢبِــُٔونِے', expected: 'أنبونے' },
    { raw: 'كَدَأْبِ بِـَٔايَٰتِنَآ كَذَّبُوا', token: 'بِـَٔايَٰتِنَآ', expected: 'بايتنا' },
    { raw: 'يَقْتُلُونَ اَ۬لنَّبِيٓـِٕۧنَ بِغَيْرِ', token: 'اَ۬لنَّبِيٓـِٕۧنَ', expected: 'النبين' },
    { raw: 'مِنْ اِ۪للُّؤْلُوِٕ كَذَلِكَ', token: 'اِ۪للُّؤْلُوِٕ', expected: 'اللؤلو' },
  ];
  for (const s of samples) {
    const tr = transformQuranTextForDisplay(s.raw, stripOnly);
    const start = s.raw.indexOf(s.token);
    const end = start + s.token.length;
    const mapped = tr.mapSpan({ rawStart: start, rawEnd: end });
    assert.equal(tr.text.slice(mapped.rawStart, mapped.rawEnd), s.expected);
  }
});

test('14. منع انزلاق تظليل البحث عن U+0655 منفردة في ورش 2:60 (وسائر المواضع الـ 13) إلى U+06E7 وحده مع سلامة تظليل الكلمات والحروف', () => {
  const warshRaw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );
  const warshSurahs = Array.isArray(warshRaw) ? warshRaw : warshRaw.surahs;
  const warshEngine = getSharedSearchEngine(warshSurahs, 'warsh');

  const stripOnly = {
    removeDots: false,
    stripTashkeel: true,
  };
  const dotlessStrip = {
    removeDots: true,
    stripTashkeel: true,
  };

  // البحث عن U+0655 منفردة: تبقى نتائج البحث (37) دون تغيير، لكن التظليل في 2:60 وكل المواضع الـ 13
  // لا ينزلق إلى U+06E7 (ۧ) وحده بعد تجريد U+0655 و U+0650.
  const hamzaBelowRes = warshEngine.search('\u0655', { reading: 'warsh' });
  assert.equal(hamzaBelowRes.matches.length, 37, 'بقاء نتائج البحث عن U+0655 في ورش كما هي (37)');

  const match260 = hamzaBelowRes.matches.find(
    (m: any) => m.surahNumber === 2 && m.ayahNumber === 60
  );
  assert.ok(match260, 'وجود تطابق U+0655 في ورش 2:60');
  assert.equal(match260.matchedSlice, '\u0655\u0650\u06E7', 'النطاق الخام يشمل U+06E7 الملحق');

  for (const opts of [stripOnly, dotlessStrip]) {
    const tr260 = transformQuranTextForDisplay(match260.rawAyahText, opts);
    const dsp260 = tr260.mapSpan({ rawStart: match260.rawMatchStart, rawEnd: match260.rawMatchEnd });
    assert.equal(dsp260.rawEnd - dsp260.rawStart, 0, 'عدم انزلاق التظليل في ورش 2:60 إلى U+06E7 وحده');
    assert.equal(buildLayeredHighlightSpans(tr260.text, [dsp260]).length, 0, 'عدم توليد طبقة تظليل فارغة أو خاطئة');
  }

  for (const m of hamzaBelowRes.matches) {
    const tr = transformQuranTextForDisplay(m.rawAyahText, stripOnly);
    const dsp = tr.mapSpan({ rawStart: m.rawMatchStart, rawEnd: m.rawMatchEnd });
    assert.equal(
      tr.text.slice(dsp.rawStart, dsp.rawEnd),
      '',
      `عدم انزلاق تظليل U+0655 في ورش ${m.surahNumber}:${m.ayahNumber}`
    );
  }

  // اختفاء التظليل المباشر لعلامة الضبط الصغيرة U+06E7 عند تعطيل التشكيل، وبقاؤه عند تفعيل التشكيل
  const w260Raw = match260.rawAyahText;
  const idx06E7 = w260Raw.indexOf('\u06E7');
  const tr260 = transformQuranTextForDisplay(w260Raw, stripOnly);
  const direct06E7Stripped = tr260.mapSpan({ rawStart: idx06E7, rawEnd: idx06E7 + 1 });
  assert.equal(tr260.text.slice(direct06E7Stripped.rawStart, direct06E7Stripped.rawEnd), '');
  const tr260Keep = transformQuranTextForDisplay(w260Raw, { removeDots: false, stripTashkeel: false });
  const direct06E7Keep = tr260Keep.mapSpan({ rawStart: idx06E7, rawEnd: idx06E7 + 1 });
  assert.equal(tr260Keep.text.slice(direct06E7Keep.rawStart, direct06E7Keep.rawEnd), '\u06E7');

  // سلامة تظليل البحث العادي عن الكلمات والحروف بعد التصحيح (بما في ذلك دمج الألف بعد ٔ)
  const normalChecks: Array<{ query: string; surah: number; ayah: number; expected: string }> = [
    { query: 'امرئ', surah: 24, ayah: 11, expected: 'امرے' },
    { query: 'شاطئ', surah: 28, ayah: 30, expected: 'شطے' },
    { query: 'اللؤلؤ', surah: 56, ayah: 25, expected: 'اللؤلو' },
    { query: 'لجبريل', surah: 2, ayah: 96, expected: 'لـجبريل' },
    { query: 'إبراهيم', surah: 2, ayah: 123, expected: 'إبرهـيم' },
    { query: 'جاءنا', surah: 67, ayah: 9, expected: 'جآءنا' },
  ];
  for (const c of normalChecks) {
    const hit = warshEngine
      .search(c.query, { reading: 'warsh' })
      .matches.find((m: any) => m.surahNumber === c.surah && m.ayahNumber === c.ayah);
    assert.ok(hit, `وجود تطابق "${c.query}" في ورش ${c.surah}:${c.ayah}`);
    const tr = transformQuranTextForDisplay(hit.rawAyahText, stripOnly);
    const dsp = tr.mapSpan({ rawStart: hit.rawMatchStart, rawEnd: hit.rawMatchEnd });
    assert.equal(tr.text.slice(dsp.rawStart, dsp.rawEnd), c.expected);
    assert.equal(buildLayeredHighlightSpans(tr.text, [dsp]).length, 1);
  }

  // بقاء تظليل الألف في تسلسل َٔا (raw = U+0654 U+064E U+0627) عند البحث عن الألف/ألف الوصل
  const alifHit = warshEngine
    .search('ٱ', { reading: 'warsh' })
    .matches.find((m: any) => m.surahNumber === 2 && m.ayahNumber === 32 && m.matchedSlice === '\u0654\u064E\u0627');
  assert.ok(alifHit, 'وجود تطابق َٔا في ورش 2:32 عند البحث عن الألف');
  const tr232 = transformQuranTextForDisplay(alifHit.rawAyahText, stripOnly);
  const dsp232 = tr232.mapSpan({ rawStart: alifHit.rawMatchStart, rawEnd: alifHit.rawMatchEnd });
  assert.equal(tr232.text.slice(dsp232.rawStart, dsp232.rawEnd), 'ا');
});

test('15. تجريد الشدة U+0651 الكامل في حفص وورش (بما في ذلك مواضع لفظ الجلالة والترتيب المعكوس في ورش 67:10) دون حقن ZWJ ودون تغيير النص عند التعطيل', () => {
  const countChar = (str: string, ch: string) => {
    let n = 0;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === ch) n++;
    }
    return n;
  };

  const keepOpts = { removeDots: false, stripTashkeel: false };
  const stripOnly = { removeDots: false, stripTashkeel: true };
  const dotlessStrip = { removeDots: true, stripTashkeel: true };

  const corpora: Array<{ label: string; file: string; expectedRawAyahShadda: number; expectedRawNameShadda: number }> = [
    { label: 'hafs', file: 'src/data/quranCorpus.json', expectedRawAyahShadda: 22678, expectedRawNameShadda: 48 },
    { label: 'warsh', file: 'src/data/madani/quranCorpus_madani.json', expectedRawAyahShadda: 21723, expectedRawNameShadda: 0 },
  ];

  for (const c of corpora) {
    const surahs = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), c.file), 'utf8'));
    let rawAyahShadda = 0;
    let rawNameShadda = 0;
    let keptAyahShadda = 0;
    let keptNameShadda = 0;

    for (const s of surahs) {
      const sname: string = s.name || '';
      rawNameShadda += countChar(sname, '\u0651');
      const keptName = transformQuranTextForDisplay(sname, keepOpts).text;
      assert.equal(keptName, sname, `بقاء اسم السورة ${s.number} (${c.label}) مطابقاً عند تعطيل بدون تشكيل`);
      keptNameShadda += countChar(keptName, '\u0651');

      for (const opts of [stripOnly, dotlessStrip]) {
        const strippedName = transformQuranTextForDisplay(sname, opts).text;
        assert.equal(countChar(strippedName, '\u0651'), 0, `خلو اسم السورة ${s.number} (${c.label}) من الشدة`);
        assert.equal(countChar(strippedName, '\u200D'), 0, `عدم حقن ZWJ في اسم السورة ${s.number} (${c.label})`);
      }

      for (const a of s.ayahs) {
        const raw: string = a.textUthmani || a.textSimple || '';
        rawAyahShadda += countChar(raw, '\u0651');
        const kept = transformQuranTextForDisplay(raw, keepOpts).text;
        assert.equal(kept, raw, `بقاء نص الآية ${s.number}:${a.numberInSurah} (${c.label}) مطابقاً عند تعطيل بدون تشكيل`);
        keptAyahShadda += countChar(kept, '\u0651');

        for (const opts of [stripOnly, dotlessStrip]) {
          const stripped = transformQuranTextForDisplay(raw, opts).text;
          assert.equal(
            countChar(stripped, '\u0651'),
            0,
            `خلو الآية ${s.number}:${a.numberInSurah} (${c.label}, removeDots=${opts.removeDots}) من الشدة`
          );
          assert.equal(
            countChar(stripped, '\u200D'),
            0,
            `عدم حقن ZWJ في الآية ${s.number}:${a.numberInSurah} (${c.label}, removeDots=${opts.removeDots})`
          );
        }
      }
    }

    assert.equal(rawAyahShadda, c.expectedRawAyahShadda, `إجمالي U+0651 الخام في آيات ${c.label}`);
    assert.equal(rawNameShadda, c.expectedRawNameShadda, `إجمالي U+0651 الخام في أسماء سور ${c.label}`);
    assert.equal(keptAyahShadda, rawAyahShadda, `حفظ جميع شدّات آيات ${c.label} عند التعطيل`);
    assert.equal(keptNameShadda, rawNameShadda, `حفظ جميع شدّات أسماء سور ${c.label} عند التعطيل`);
  }

  // أمثلة مواضع لفظ الجلالة في حفص وورش (ألف منفصلة، ألف متصلة، بدون ألف، اللهم، وءالله)
  const samples: Array<[string, string]> = [
    ['ٱللَّهُ', 'الله'],
    ['وَٱللَّهُ', 'والله'],
    ['بِٱللَّهِ', 'بالله'],
    ['تَٱللَّهِ', 'تالله'],
    ['فَٱللَّهُ', 'فالله'],
    ['لِلَّهِ', 'لله'],
    ['وَلِلَّهِ', 'ولله'],
    ['فَلِلَّهِ', 'فلله'],
    ['ٱللَّهُمَّ', 'اللهم'],
    ['ءَآللَّهُ', 'ءالله'],
    ['اللَّهُ', 'الله'],
    ['وَاللَّهُ', 'والله'],
    ['بِاللَّهِ', 'بالله'],
    ['اللَّهُمَّ', 'اللهم'],
    // ترتيب معكوس (فتحة قبل شدة) كما في ورش 67:10
    ['كَذَٰبَ', 'كذب'],
    ['لَلََّهُ', 'لله'],
  ];
  for (const [input, expected] of samples) {
    assert.equal(transformQuranTextForDisplay(input, keepOpts).text, input);
    const stripped = transformQuranTextForDisplay(input, stripOnly).text;
    assert.equal(stripped, expected, `تجريد "${input}" => "${expected}"`);
    assert.equal(countChar(stripped, '\u0651'), 0);
    assert.equal(countChar(stripped, '\u200D'), 0);
  }
});

test('16. توحيد إزالة جميع أشكال الهمزة التسعة في العرض غير المنقوط (removeDots: true) مع حفظ الحروف الأساسية وعزل «بلا تشكيل» ودقة التظليل', () => {
  const keepOpts = { removeDots: true, stripTashkeel: false };
  const stripOpts = { removeDots: true, stripTashkeel: true };
  const plainOnlyOpts = { removeDots: false, stripTashkeel: true };

  // 1) الرموز التسعة تحت وضعي removeDots: true
  const symbolRules: Array<[string, string]> = [
    ['\u0621', ''], // ء
    ['\u0623', '\u0627'], // أ -> ا
    ['\u0625', '\u0627'], // إ -> ا
    ['\u0622', '\u0627'], // آ -> ا
    ['\u0671', '\u0627'], // ٱ -> ا
    ['\u0624', '\u0648'], // ؤ -> و
    ['\u0626', '\u0649'], // ئ -> ى (دون حقن U+0654)
    ['\u0654', ''],
    ['\u0655', ''],
  ];
  for (const [src, expected] of symbolRules) {
    assert.equal(transformQuranTextForDisplay(src, keepOpts).text, expected);
    assert.equal(transformQuranTextForDisplay(src, stripOpts).text, expected);
  }
  // التأكد من عدم حقن U+0654 عند تحويل ئ وحذف الكشيدة المرتبطة بـ U+0654/U+0655 فقط
  assert.equal(transformQuranTextForDisplay('سَيِّئًا', stripOpts).text, 'سىىا');
  assert.equal(transformQuranTextForDisplay('شَيْـًٔا', keepOpts).text, 'سَىًْا');
  assert.equal(transformQuranTextForDisplay('شَيْـًٔا', stripOpts).text, 'سىا');
  assert.equal(transformQuranTextForDisplay('اَ۬لنَّبِيٓـِٕۧنَ', keepOpts).text, 'اَ۬لٮَّٮِىِٓۧںَ');
  // إبقاء U+06E7 خارج النطاق (مع بقاء كشيدة مستقلة غير مرتبطة بـ 0654/0655)
  assert.ok(transformQuranTextForDisplay('اَ۬لنَّبِيٓـِٕۧنَ', keepOpts).text.includes('\u06E7'));
  assert.ok(transformQuranTextForDisplay('لِّـجِبْرِيلَ', keepOpts).text.includes('\u0640'));

  // 2) الأمثلة الإلزامية ومطابقة التمثيل مع محرك البحث غير المنقوط (باستثناء U+06E7 المؤجلة)
  const exactPairs = [
    ['شَيْـًٔا', 'سىا'],
    ['سَيِّئًا', 'سىىا'],
    ['نَسْيًۭا', 'ٮسىا'],
    ['أَنۢبِـُٔونِى', 'اٮٮوٮى'],
    ['فَٱدَّٰرَْٰٔتُمْ', 'ڡادرٮم'],
    ['قُرْءَٰنًا', 'ڡرٮا'],
    ['أَفْـِٔدَتَهُمْ', 'اڡدٮهم'],
    ['اِ۬للُّؤْلُوِٕ', 'اللولو'],
    ['ءَامَنُوا', 'امٮوا'],
    ['يُؤْمِنُونَ', 'ىومٮوں'],
  ];
  for (const [word, expected] of exactPairs) {
    assert.equal(transformQuranTextForDisplay(word, stripOpts).text, expected, `display ${word}`);
    assert.equal(
      normalizeTextForStatisticalStandard(word, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
      expected,
      `search ${word}`
    );
  }
  assert.equal(transformQuranTextForDisplay('اَ۬لنَّبِيٓـِٕۧنَ', stripOpts).text, 'الٮٮىں');

  // 3) عزل تام لوضع «بلا تشكيل» وحده (removeDots: false)
  const plainSample = transformQuranTextForDisplay('ءَامَنُوا شَيْـًٔا سَيِّئًا قُرْءَٰنًا أَفْـِٔدَتَهُمْ اِ۬للُّؤْلُوِٕ', plainOnlyOpts).text;
  for (const kept of ['\u0621', '\u0623', '\u0624', '\u0626']) {
    assert.ok(plainSample.includes(kept), `يجب أن يحتفظ وضع «بلا تشكيل» وحده بالحرف ${kept}`);
  }

  // 4) مسح شامل للمصحفين (حفص 6236 آية وورش 6214 آية)
  const hamzaLeakRe = /[\u0621\u0622\u0623\u0624\u0625\u0626\u0654\u0655\u0671]/;
  const danglingKashidaRe = /\u0640+[\u0654\u0655]/;
  for (const relPath of ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json']) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8'));
    const surahs = Array.isArray(raw) ? raw : raw.surahs;
    for (const s of surahs) {
      for (const a of s.ayahs) {
        for (const opts of [keepOpts, stripOpts]) {
          const out = transformQuranTextForDisplay(a.textUthmani, opts).text;
          assert.equal(hamzaLeakRe.test(out), false, `تسرب همزة في ${relPath} ${s.number}:${a.numberInSurah}`);
          assert.equal(danglingKashidaRe.test(out), false, `كشيدة معلقة في ${relPath} ${s.number}:${a.numberInSurah}`);
        }
      }
    }
  }

  // 5) دقة mapSpan للتظليل في المواضع المحددة بالتقرير
  const loadAyah = (relPath: string, surahNum: number, ayahNum: number): string => {
    const ayahs = loadSurahAyahs(relPath, surahNum);
    return ayahs.find((a) => a.numberInSurah === ayahNum)!.textUthmani;
  };
  const highlightCases: Array<[string, number, number, string, string, string]> = [
    ['src/data/quranCorpus.json', 2, 48, 'شيا', 'سَىًْۭا', 'سىا'],
    ['src/data/quranCorpus.json', 2, 31, 'انبوني', 'اَٮۢٮُِوٮِى', 'اٮٮوٮى'],
    ['src/data/quranCorpus.json', 2, 72, 'فادرتم', 'ڡَادَّٰرَْٰٮُمْ', 'ڡادرٮم'],
    ['src/data/madani/quranCorpus_madani.json', 2, 60, 'النبيين', 'اَ۬لٮَّٮِىِٓۧںَ', 'الٮٮىں'],
    ['src/data/madani/quranCorpus_madani.json', 24, 11, 'امرئ', 'اِ۪مْرِىٖ', 'امرى'],
    ['src/data/madani/quranCorpus_madani.json', 56, 25, 'اللؤلؤ', 'اِ۬للُّوْلُوِ', 'اللولو'],
    ['src/data/quranCorpus.json', 12, 2, 'رٮ', 'رَْٰٮً', 'رٮ'],
  ];
  for (const [relPath, s, a, q, expectedKeep, expectedStrip] of highlightCases) {
    const ayahText = loadAyah(relPath, s, a);
    const sp = findStandardsMatchesInText(ayahText, q, DOTLESS_CATEGORIES_PROFILE, {
      forceDotless: true,
      dotlessMatchMode: 'reader_dotless',
    })[0];
    assert.ok(sp, `يجب إيجاد تطابق لـ ${q} في ${s}:${a}`);
    const kt = transformQuranTextForDisplay(ayahText, keepOpts);
    const st = transformQuranTextForDisplay(ayahText, stripOpts);
    const mk = kt.mapSpan(sp);
    const ms = st.mapSpan(sp);
    assert.equal(kt.text.slice(mk.rawStart, mk.rawEnd), expectedKeep, `keep highlight ${s}:${a}`);
    assert.equal(st.text.slice(ms.rawStart, ms.rawEnd), expectedStrip, `strip highlight ${s}:${a}`);
  }
});

