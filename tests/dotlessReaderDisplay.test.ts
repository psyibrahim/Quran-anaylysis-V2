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
    dotlessNoonMode: 'dotted',
    stripTashkeel: false,
  });
  assert.deepEqual(defaultEffective, {
    removeDots: false,
    noonMode: 'dotted',
    stripTashkeel: false,
  });
  assert.equal(transformQuranTextForDisplay(rawAyah1, defaultEffective).text, rawAyah1);

  // عند تفعيل المستخدم لخيار «غير منقوط» يعمل التحويل البصري دون مساس بالبسملة الأصلية
  const enabledEffective = resolveEffectiveDisplayOptions(DOTLESS_CATEGORIES_PROFILE, {
    dotlessEnabled: true,
    dotlessNoonMode: 'dotted',
    stripTashkeel: false,
  });
  assert.equal(enabledEffective.removeDots, true);
  assert.equal(
    transformQuranTextForDisplay(rawAyah1, enabledEffective).text.replace(/^\uFEFF/, ''),
    'ٮِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِىمِ'
  );
});

test('2. التحكم المستقل في تنقيط النون (منقوطة ← ن vs غير منقوطة ← ٮ/ں حسب موضع الاتصال)', () => {
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const baqarahHafs = loadSurahAyahs('src/data/quranCorpus.json', 2);
  const qalamHafs = loadSurahAyahs('src/data/quranCorpus.json', 68);

  const ayah5Fatihah = fatihahHafs[4].textUthmani; // إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ
  const dottedNoon = toDotlessQuranText(ayah5Fatihah, 'dotted');
  const dotlessNoon = toDotlessQuranText(ayah5Fatihah, 'dotless');

  // نون منقوطة تبقي النون منقوطة
  assert.ok(dottedNoon.includes('نَعْٮُدُ'));
  assert.ok(dottedNoon.includes('نَسْٮَعِىنُ'));

  // نون غير منقوطة تحول النون الابتدائية/الوسطية إلى ٮ (U+066E) والنهائية إلى ں (U+06BA)
  assert.ok(!dotlessNoon.includes('\u0646'), 'لا تبقى أي نون منقوطة عند تفعيل النون غير المنقوطة');
  assert.ok(dotlessNoon.includes('ٮَعْٮُدُ'), 'النون الابتدائية المتصلة تتحول إلى ٮ متصلة');
  assert.ok(dotlessNoon.includes('ٮَسْٮَعِىںُ'), 'النون النهائية المتصلة تتحول إلى ں مع بقاء ضمتها');

  // نون متطرفة بعد حرف غير متصل (مِن، يُؤْمِنُونَ، نٓ)
  const ayah3Baqarah = baqarahHafs[2].textUthmani; // ...وَمِمَّا رَزَقْنَٰهُمْ يُنفِقُونَ
  const dotlessBaqarah3 = toDotlessQuranText(ayah3Baqarah, 'dotless');
  assert.ok(!dotlessBaqarah3.includes('\u0646'));
  assert.ok(dotlessBaqarah3.includes('رَرَڡْٮَٰهُمْ'), 'النون الوسطية المتصلة (رزقناهم) تأخذ ٮ وتبقي باقي الحروف متسقة');
  assert.ok(dotlessBaqarah3.includes('ىُٮڡِڡُوںَ'), 'النون الوسطية ٮ والنون ما قبل الأخيرة المتصلة ں');

  // سورة القلم الآية 1: نٓ ۚ وَٱلْقَلَمِ وَمَا يَسْطُرُونَ
  const ayah1Qalam = qalamHafs[0].textUthmani;
  const dotlessQalam1 = toDotlessQuranText(ayah1Qalam, 'dotless');
  assert.ok(dotlessQalam1.includes('\u06BA\u0653'), 'النون المنفردة نٓ تتحول إلى ںٓ مع بقاء المدة');
  // خريطة DOTLESS_CATEGORIES_PROFILE الأصلية في المحرك لم تتعدل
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
    dotlessNoonMode: 'dotless',
    stripTashkeel: true,
  });
  assert.equal(canonicalStrip.removeDots, false);
  assert.equal(canonicalStrip.stripTashkeel, true);

  // البقرة 2:2 — إزالة علامتي الوقف المتعانقتين (ۛ) والميم السفلية (ۭ) مع حفظ ٰ و ٱ ومنع الفراغات المزدوجة
  const ayah2 = baqarahHafs[1].textUthmani;
  const strippedAyah2 = transformQuranTextForDisplay(ayah2, canonicalStrip).text;
  assert.equal(strippedAyah2, 'ذٰلك ٱلكتٰب لا ريب فيه هدى للمتقين');

  // البقرة 2:9 و 2:5 — إزالة الصفر المستدير (۟) من ءَامَنُوا۟ وأُو۟لَٰٓئِكَ والمدة (ٓ)
  const ayah9 = baqarahHafs[8].textUthmani;
  const strippedAyah9 = transformQuranTextForDisplay(ayah9, canonicalStrip).text;
  assert.ok(strippedAyah9.includes('ءامنوا'), 'حذف الصفر المستدير ۟ فوق الألف الأخيرة في ءَامَنُوا۟');
  assert.ok(!strippedAyah9.includes('\u06DF'));

  const ayah5 = baqarahHafs[4].textUthmani;
  const strippedAyah5 = transformQuranTextForDisplay(ayah5, canonicalStrip).text;
  assert.equal(strippedAyah5, 'أولٰئك علىٰ هدى من ربهم وأولٰئك هم ٱلمفلحون', 'حذف ۟ و ۭ و ۖ دون فراغ مزدوج مع حفظ ٰ و ٱ');

  // البقرة 2:258 — إزالة الصفر المستطيل القائم (۠) من أَنَا۠
  const ayah258 = baqarahHafs[257].textUthmani;
  const strippedAyah258 = transformQuranTextForDisplay(ayah258, canonicalStrip).text;
  assert.ok(strippedAyah258.includes('أنا '), 'حذف الصفر القائم ۠ من أَنَا۠');
  assert.ok(!strippedAyah258.includes('\u06E0'));

  // البقرة 2:31 و 2:10 و 2:22 — حذف الميم الصغيرة العلوية (ۢ) وحفظ الهمزة على كشيدة (ـٔ) والياء الصغيرة (ۦ) والواو الصغيرة (ۥ)
  const ayah31 = baqarahHafs[30].textUthmani;
  const strippedAyah31 = transformQuranTextForDisplay(ayah31, canonicalStrip).text;
  assert.ok(strippedAyah31.includes('أنبـٔونى'), 'حذف ميم الإقلاب ۢ وحفظ الهمزة ـٔ');
  assert.ok(strippedAyah31.includes('صٰدقين'));

  const ayah22 = baqarahHafs[21].textUthmani;
  const strippedAyah22 = transformQuranTextForDisplay(ayah22, canonicalStrip).text;
  assert.ok(strippedAyah22.includes('بهۦ'), 'حفظ الياء الصغيرة ۦ في بهۦ');

  const ayah17 = baqarahHafs[16].textUthmani;
  const strippedAyah17 = transformQuranTextForDisplay(ayah17, canonicalStrip).text;
  assert.ok(strippedAyah17.includes('حولهۥ'), 'حفظ الواو الصغيرة ۥ في حولهۥ');

  // البقرة 2:245 و الطور 52:37 — علامات صغيرة ملتصقة داخل الكلمة (ۜ في يبصۜط و ۣ في المصۣيطرون)
  const ayah245 = baqarahHafs[244].textUthmani;
  assert.ok(transformQuranTextForDisplay(ayah245, canonicalStrip).text.includes('ويبصط'));
  const ayah37Tur = turHafs[36].textUthmani;
  assert.ok(transformQuranTextForDisplay(ayah37Tur, canonicalStrip).text.includes('ٱلمصيطرون'));

  // هود 11:41 و يوسف 12:11 و فصلت 41:44 — إزالة الإمالة ۪ والإشمام ۫ والتسهيل ۬
  assert.ok(transformQuranTextForDisplay(hudHafs[40].textUthmani, canonicalStrip).text.includes('مجرىٰها'));
  assert.ok(transformQuranTextForDisplay(yusufHafs[10].textUthmani, canonicalStrip).text.includes('تأمنا'));
  assert.ok(transformQuranTextForDisplay(fussilatHafs[43].textUthmani, canonicalStrip).text.includes('ءاعجمى'));

  // الأنبياء 21:88 — حفظ النون الصغيرة (ۨ) في نُۨجِى
  assert.ok(transformQuranTextForDisplay(anbiyaHafs[87].textUthmani, canonicalStrip).text.includes('نۨجى'));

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
    noonMode: 'dotted',
    stripTashkeel: false,
  }).text;
  assert.equal(restored, ayah2);
});

test('4 & 5. مصفوفة الحالات المجمعة: غير منقوط + نون (منقوطة/غير منقوطة) + بدون تشكيل في مسار واحد', () => {
  const fatihahHafs = loadSurahAyahs('src/data/quranCorpus.json', 1);
  const rawBasmalah = fatihahHafs[0].textUthmani.replace(/^\uFEFF/, '');

  // الحالة أ: غير منقوط + نون منقوطة + بدون تشكيل
  const dotlessDottedNoonNoTashkeel = transformQuranTextForDisplay(rawBasmalah, {
    removeDots: true,
    noonMode: 'dotted',
    stripTashkeel: true,
  }).text;
  assert.equal(dotlessDottedNoonNoTashkeel, 'ٮسم ٱلله ٱلرحمٰن ٱلرحىم');

  // الحالة ب: غير منقوط + نون غير منقوطة + بدون تشكيل
  const dotlessDotlessNoonNoTashkeel = transformQuranTextForDisplay(rawBasmalah, {
    removeDots: true,
    noonMode: 'dotless',
    stripTashkeel: true,
  }).text;
  assert.equal(dotlessDotlessNoonNoTashkeel, 'ٮسم ٱلله ٱلرحمٰں ٱلرحىم');

  // الحالة ج: معيار غير الفئات غير المنقوطة يجبر removeDots=false و noonMode=dotted حتى مع وجود تفضيل سابق
  const hamzaNoTashkeel = resolveEffectiveDisplayOptions(INDEPENDENT_HAMZA_PROFILE, {
    dotlessEnabled: true,
    dotlessNoonMode: 'dotless',
    stripTashkeel: true,
  });
  assert.equal(
    transformQuranTextForDisplay(rawBasmalah, hamzaNoTashkeel).text,
    'بسم ٱلله ٱلرحمٰن ٱلرحيم'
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
      dotlessNoonMode: 'dotless',
      stripTashkeel: false,
    });
    assert.equal(eff.removeDots, false);
    assert.equal(transformQuranTextForDisplay(ayah1Raw, eff).text, snapshot);
  }

  // تكرار التحويل على النص الأصلي ينتج ذات النتيجة دائماً
  const opts = { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true };
  const pass1 = transformQuranTextForDisplay(ayah1Raw, opts).text;
  const pass2 = transformQuranTextForDisplay(ayah1Raw, opts).text;
  assert.equal(pass1, pass2);
  assert.equal(surah112[0].textUthmani, snapshot);
});

test('8. دعم رواية ورش (المصحف المدني) مع الخيارات الثلاثة وإزالة علامات الوصل/النقل/الوقف الملتصقة وحفظ ۧ و ۨ و ٕ', () => {
  const baqarahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 2);
  const fatihahWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 1);
  const arafWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 7);
  const yusufWarsh = loadSurahAyahs('src/data/madani/quranCorpus_madani.json', 12);

  // الفاتحة في ورش تحتوي على علامات الوصل ۬ و ۪ وعلامات الوقف الملتصقة ۖ
  const fatihah3Stripped = transformQuranTextForDisplay(fatihahWarsh[2].textUthmani, {
    removeDots: false,
    noonMode: 'dotted',
    stripTashkeel: true,
  }).text;
  assert.equal(fatihah3Stripped, 'ملك يوم الدين', 'إزالة اِ۬ و ۖ الملتصقة دون فراغات أو إسقاط حروف');

  const fatihah5Stripped = transformQuranTextForDisplay(fatihahWarsh[4].textUthmani, {
    removeDots: false,
    noonMode: 'dotted',
    stripTashkeel: true,
  }).text;
  assert.equal(fatihah5Stripped, 'اهدنا الصرٰط المستقيم', 'إزالة ۪ من اُ۪هْدِنَا وحفظ ٰ');

  const ayahWithYehBarree = baqarahWarsh.find((a) => a.textUthmani.includes('\u06D2'));
  assert.ok(ayahWithYehBarree, 'وجود ے في ورش');

  const dotlessNoTashkeel = transformQuranTextForDisplay(ayahWithYehBarree!.textUthmani, {
    removeDots: true,
    noonMode: 'dotless',
    stripTashkeel: true,
  }).text;
  assert.ok(!dotlessNoTashkeel.includes('\u06D2'), 'تحويل ے إلى ى');
  assert.ok(!dotlessNoTashkeel.includes('\u0646'), 'إزالة نقط النون في ورش');
  assert.ok(dotlessNoTashkeel.includes('ى'));

  // البقرة 2:60 في ورش — حفظ الياء الصغيرة ۧ والهمزة التحتية ٕ
  const ayah60Warsh = baqarahWarsh[59].textUthmani;
  assert.ok(ayah60Warsh.includes('\u06E7') && ayah60Warsh.includes('\u0655'));
  const warshPreserved = transformQuranTextForDisplay(ayah60Warsh, {
    removeDots: true,
    noonMode: 'dotless',
    stripTashkeel: true,
  }).text;
  assert.ok(warshPreserved.includes('\u06E7'), 'حفظ علامة ۧ في ورش حتى مع إزالة النقاط والتشكيل');
  assert.ok(warshPreserved.includes('\u0655'), 'حفظ الهمزة التحتية ٕ في ورش');

  // يوسف 12:110 في ورش — حفظ النون الصغيرة ۨ في فَنُۨجِے
  const yusuf110Warsh = yusufWarsh[109].textUthmani;
  assert.ok(
    transformQuranTextForDisplay(yusuf110Warsh, {
      removeDots: false,
      noonMode: 'dotted',
      stripTashkeel: true,
    }).text.includes('فنۨجے')
  );

  // الأعراف 7:206 في ورش — إزالة ۖ۩ الملتصقتين بنهاية الكلمة
  const araf206Warsh = arafWarsh[205].textUthmani;
  const araf206WarshStripped = transformQuranTextForDisplay(araf206Warsh, {
    removeDots: false,
    noonMode: 'dotted',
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
    noonMode: 'dotless',
    stripTashkeel: true,
  });

  const mapped = transformed.mapSpan({
    rawStart,
    rawEnd: rawStart + targetWord.length,
  });

  assert.equal(
    transformed.text.slice(mapped.rawStart, mapped.rawEnd),
    'ٱلمڡلحوں',
    'تظل حدود تظليل نتائج البحث متطابقة بعد إزالة التشكيل وتحويل النون و ئ -> ىٔ'
  );

  // التحقق من بقاء الوحدات الإحصائية وعدد الكلمات مستقلة تماماً عن خيارات العرض
  assert.equal(
    tokenizeOriginalQuranWords(ayah5).length,
    tokenizeOriginalQuranWords(transformed.text).length
  );
  const stats = analyzeTextWithStandard(ayah5, DOTLESS_CATEGORIES_PROFILE);
  assert.ok(stats.totalUnits > 0);
});

test('10. حفظ تفضيلات العرض في التخزين المحلي وإلزامية الحدود البصرية في QuranReader.tsx', () => {
  const mockStorage = createMockStorage();

  // القيم الافتراضية قبل وجود أي بيانات محفوظة
  assert.deepEqual(loadQuranDisplayPreferences(mockStorage), DEFAULT_QURAN_DISPLAY_PREFS);

  // حفظ وتفقد الاسترجاع
  saveQuranDisplayPreferences(
    {
      dotlessEnabled: true,
      dotlessNoonMode: 'dotless',
      stripTashkeel: true,
    },
    mockStorage
  );

  assert.deepEqual(loadQuranDisplayPreferences(mockStorage), {
    dotlessEnabled: true,
    dotlessNoonMode: 'dotless',
    stripTashkeel: true,
  });
  // التأكد من حفظ الأعلام فقط دون أي نص قرآني محوّل
  assert.deepEqual(mockStorage.keys().sort(), [
    QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled,
    QURAN_DISPLAY_STORAGE_KEYS.dotlessNoonMode,
    QURAN_DISPLAY_STORAGE_KEYS.stripTashkeel,
  ].sort());

  // فحص شيفرة QuranReader.tsx للتحقق من شروط الظهور والخطوط والانتقال بين المعايير
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  assert.ok(readerSource.includes('isDotlessStandardActive'));
  assert.ok(readerSource.includes('resolveEffectiveDisplayOptions'));
  assert.ok(readerSource.includes("label: 'منقوط'") && readerSource.includes("label: 'غير منقوط'"));
  assert.ok(readerSource.includes("label: 'منقوطة'") && readerSource.includes("label: 'غير منقوطة'"));
  assert.ok(readerSource.includes("label: 'بالتشكيل'") && readerSource.includes("label: 'بدون تشكيل'"));
  // خيارا النقط والنون داخل كتلة {isDotlessStandardActive && (...)}، بينما خيار التشكيل خارجها دائماً
  assert.ok(readerSource.includes('{isDotlessStandardActive && ('));
  // خط العرض غير المنقوط مرتبط فقط بتفعيل removeDots (isDotlessDisplayActive)
  assert.ok(readerSource.includes("isDotlessDisplayActive ? 'font-quran-dotless' : ''"));
});

test('11. فحص شامل لجميع آيات القرآن الكريم في حفص وورش: إزالة 100% من العلامات المصنفة وحفظ 100% من العناصر البنيوية دون فراغات شاذة', () => {
  const corpora = [
    'src/data/quranCorpus.json',
    'src/data/madani/quranCorpus_madani.json',
  ];

  const preservedStructuralChars = ['\u0671', '\u0670', '\u06E5', '\u06E6', '\u06E7', '\u06E8', '\u0654', '\u0655', '\u0640'];

  for (const relPath of corpora) {
    const fullPath = path.resolve(process.cwd(), relPath);
    const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const surahs = Array.isArray(raw) ? raw : raw.surahs;

    let rawStructuralCount = 0;
    let outStructuralCount = 0;

    for (const s of surahs) {
      for (const a of s.ayahs) {
        const rawText: string = a.textUthmani;
        const result = transformQuranTextForDisplay(rawText, {
          removeDots: false,
          noonMode: 'dotted',
          stripTashkeel: true,
        }).text;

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

        for (const mark of preservedStructuralChars) {
          rawStructuralCount += rawText.split(mark).length - 1;
          outStructuralCount += result.split(mark).length - 1;
        }
      }
    }

    assert.equal(
      outStructuralCount,
      rawStructuralCount,
      `تطابق تام لعدد العناصر البنيوية المحفوظة في ${relPath}`
    );
  }
});
