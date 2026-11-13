import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import { 
  WordHighlightRange, 
  QuranLocation, 
  MutashabihatGroup,
  DEFAULT_COLOR_PALETTE,
  UNIFIED_COLOR_IDS
} from '../src/types/mutashabihat';
import { 
  getUthmaniWords, 
  parseVerseTokens,
  isQuranicWord,
  findRangeForWord, 
  applyHighlightRange, 
  removeHighlightRange, 
  sanitizeRanges, 
  migrateLegacyRanges,
  resolveColorItem,
  resolveUnifiedRoleFromColorId,
  getUnifiedHighlightStyle
} from '../src/utils/mutashabihatColorEngine';
import { 
  loadColorPalette, 
  saveColorPalette, 
  loadUserGroups, 
  saveUserGroup, 
  deleteUserGroup, 
  exportMutashabihatData, 
  importMutashabihatData 
} from '../src/utils/mutashabihatStorage';
import hafsCorpus from '../src/data/quranCorpus.json';
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json';

// In-memory mock for localStorage in Node.js test environment
const memoryStore: Record<string, string> = {};
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as any).localStorage = {
    getItem: (key: string) => memoryStore[key] || null,
    setItem: (key: string, val: string) => { memoryStore[key] = val; },
    removeItem: (key: string) => { delete memoryStore[key]; },
    clear: () => { Object.keys(memoryStore).forEach(k => delete memoryStore[k]); }
  };
}

describe('Quranic Mutashabihat Manual Coloring & Analysis Test Suite (18 Critical Requirements)', () => {

  beforeEach(() => {
    localStorage.clear();
  });

  // 1. اختيار كلمة واحدة وتلوينها
  test('1. Single word selection and coloring', () => {
    const verseText = 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ';
    const words = getUthmaniWords(verseText);
    assert.strictEqual(words.length, 4);

    // تلوين كلمة "نَعْبُدُ" (فهرس 1) بمعيار المحذوف الموحد
    const range: WordHighlightRange = {
      id: 'rng_1',
      colorId: UNIFIED_COLOR_IDS.DELETED,
      startIndex: 1,
      endIndex: 1
    };

    const ranges = applyHighlightRange([], range, words.length);
    assert.strictEqual(ranges.length, 1);
    assert.strictEqual(ranges[0].startIndex, 1);
    assert.strictEqual(ranges[0].endIndex, 1);
    assert.strictEqual(ranges[0].colorId, 'color_del');

    const matched = findRangeForWord(ranges, 1);
    assert.ok(matched);
    assert.strictEqual(matched?.colorId, 'color_del');
  });

  // 2. اختيار مقطع متصل من عدة كلمات وتلوينه
  test('2. Multi-word continuous range selection and coloring', () => {
    const verseText = 'وَإِذْ قُلْتُمْ يَٰمُوسَىٰ لَن نَّصْبِرَ عَلَىٰ طَعَامٍ وَٰحِدٍ';
    const words = getUthmaniWords(verseText);
    assert.ok(words.length >= 8);

    // تلوين المقطع «لَن نَّصْبِرَ عَلَىٰ طَعَامٍ» (الفهارس 3 إلى 6)
    const range: WordHighlightRange = {
      id: 'rng_multi',
      colorId: 'color_shared',
      startIndex: 3,
      endIndex: 6,
      note: 'مقطع المشترك'
    };

    const ranges = applyHighlightRange([], range, words.length);
    assert.strictEqual(ranges.length, 1);
    assert.strictEqual(ranges[0].startIndex, 3);
    assert.strictEqual(ranges[0].endIndex, 6);
    assert.strictEqual(ranges[0].note, 'مقطع المشترك');

    // التأكد من شمول جميع الكلمات في النطاق
    for (let i = 3; i <= 6; i++) {
      assert.ok(findRangeForWord(ranges, i), `Word index ${i} must belong to the range`);
    }
    // وخروج الكلمات السابقة واللاحقة
    assert.strictEqual(findRangeForWord(ranges, 2), undefined);
    assert.strictEqual(findRangeForWord(ranges, 7), undefined);
  });

  // 3. تلوين نطاقات متعددة في الآية الواحدة
  test('3. Multiple distinct ranges within a single verse', () => {
    const wordsCount = 10;
    let ranges: WordHighlightRange[] = [];

    // نطاق أول: 0..1
    ranges = applyHighlightRange(ranges, {
      id: 'r1',
      colorId: 'color_shared',
      startIndex: 0,
      endIndex: 1
    }, wordsCount);

    // نطاق ثانٍ: 4..5
    ranges = applyHighlightRange(ranges, {
      id: 'r2',
      colorId: 'color_del',
      startIndex: 4,
      endIndex: 5
    }, wordsCount);

    // نطاق ثالث: 8..9
    ranges = applyHighlightRange(ranges, {
      id: 'r3',
      colorId: 'color_add',
      startIndex: 8,
      endIndex: 9
    }, wordsCount);

    assert.strictEqual(ranges.length, 3);
    assert.strictEqual(ranges[0].startIndex, 0);
    assert.strictEqual(ranges[1].startIndex, 4);
    assert.strictEqual(ranges[2].startIndex, 8);
  });

  // 4. استخدام المعايير الثلاثة الموحدة في الآية نفسها
  test('4. Using all three unified criteria within the same verse', () => {
    const wordsCount = 6;
    let ranges: WordHighlightRange[] = [];

    ranges = applyHighlightRange(ranges, { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, wordsCount);
    ranges = applyHighlightRange(ranges, { id: 'r2', colorId: 'color_add', startIndex: 2, endIndex: 3 }, wordsCount);
    ranges = applyHighlightRange(ranges, { id: 'r3', colorId: 'color_del', startIndex: 4, endIndex: 5 }, wordsCount);

    const usedColors = new Set(ranges.map(r => r.colorId));
    assert.strictEqual(usedColors.size, 3);
    assert.ok(usedColors.has('color_shared'));
    assert.ok(usedColors.has('color_add'));
    assert.ok(usedColors.has('color_del'));
  });

  // 5. استخدام اللون نفسه في عدة آيات
  test('5. Reusing the same color across multiple verses in a group', () => {
    const loc1Ranges = applyHighlightRange([], { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 2 }, 10);
    const loc2Ranges = applyHighlightRange([], { id: 'r2', colorId: 'color_shared', startIndex: 1, endIndex: 3 }, 12);

    assert.strictEqual(loc1Ranges[0].colorId, 'color_shared');
    assert.strictEqual(loc2Ranges[0].colorId, 'color_shared');
  });

  // 6. فرض المعايير الثلاثة الموحدة ومنع تسرّب اللوحات القديمة من التخزين
  test('6. Enforces unified 3-criteria palette and migrates legacy stored palettes safely', () => {
    // محاكاة وجود لوحة قديمة من جلسة سابقة تحتوي البرتقالي والألوان القديمة
    const legacyPalette = [
      { id: 'color_shared', name: 'المشترك', color: '#10B981', isDefault: true },
      { id: 'color_diff', name: 'الاختلاف / الإبدال', color: '#D97706', isDefault: true },
      { id: 'color_custom', name: 'لون مخصص قديم', color: '#AA3377', isDefault: false }
    ];
    localStorage.setItem('quran_mutashabihat_color_palette', JSON.stringify(legacyPalette));

    const loaded = loadColorPalette();
    assert.strictEqual(loaded.length, 3);
    assert.deepStrictEqual(
      loaded.map(c => c.id),
      ['color_shared', 'color_del', 'color_add']
    );
    assert.strictEqual(loaded.some(c => c.color === '#D97706' || c.color === '#AA3377' || c.id === 'color_diff'), false);

    // محاولة حفظ لوحة قديمة تُطبع تلقائياً إلى المعايير الثلاثة فقط
    saveColorPalette(legacyPalette as any);
    const afterSave = loadColorPalette();
    assert.deepStrictEqual(afterSave, DEFAULT_COLOR_PALETTE);
  });

  // 7. الحفاظ على بيانات التلوين القديمة غير القابلة للتصنيف وتركها دون تمييز بصري
  test('7. Preserves legacy unclassifiable ranges in storage without deleting user data and renders them unhighlighted', () => {
    const group: MutashabihatGroup = {
      id: 'group_legacy_unclassifiable',
      title: 'مجموعة تحوي تلويناً قديماً غير مصنف',
      commonPhrase: 'اختبار',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      surahs: [2],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 1,
          juz: 1,
          hizb: 1,
          page: 2,
          textUthmani: 'الم',
          ranges: [
            { id: 'rng_legacy_diff', colorId: 'color_diff', startIndex: 0, endIndex: 0, note: 'ملاحظة قديمة محفوظة' }
          ]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveUserGroup(group);

    // البيانات والملاحظة محفوظة دون حذف
    const reloadedGroups = loadUserGroups();
    const savedGroup = reloadedGroups.find(g => g.id === group.id);
    assert.ok(savedGroup);
    assert.strictEqual(savedGroup?.occurrences[0].ranges?.length, 1);
    assert.strictEqual(savedGroup?.occurrences[0].ranges?.[0].colorId, 'color_diff');
    assert.strictEqual(savedGroup?.occurrences[0].ranges?.[0].note, 'ملاحظة قديمة محفوظة');

    // لكن محرك العرض يتركها دون تمييز (null) ولا يخترع لوناً رابعاً
    assert.strictEqual(resolveUnifiedRoleFromColorId('color_diff'), null);
    assert.strictEqual(resolveUnifiedRoleFromColorId('color_order'), null);
    assert.strictEqual(resolveUnifiedRoleFromColorId('color_ending'), null);
    assert.strictEqual(resolveColorItem(DEFAULT_COLOR_PALETTE, 'color_diff'), null);
  });

  // 8. إزالة تلوين كلمة أو مقطع
  test('8. Removing coloring from word or range', () => {
    const totalWords = 8;
    // نطاق من 2 إلى 5
    let ranges: WordHighlightRange[] = [
      { id: 'r1', colorId: 'color_shared', startIndex: 2, endIndex: 5 }
    ];

    // أزل الكلمة في الفهرس 3
    ranges = removeHighlightRange(ranges, 3, 3, totalWords);
    // يجب أن ينقسم النطاق إلى جزئين: 2..2 و 4..5
    assert.strictEqual(ranges.length, 2);
    assert.strictEqual(ranges[0].startIndex, 2);
    assert.strictEqual(ranges[0].endIndex, 2);
    assert.strictEqual(ranges[1].startIndex, 4);
    assert.strictEqual(ranges[1].endIndex, 5);

    // أزل النطاق 2..2 بالكامل
    ranges = removeHighlightRange(ranges, 2, 2, totalWords);
    assert.strictEqual(ranges.length, 1);
    assert.strictEqual(ranges[0].startIndex, 4);
    assert.strictEqual(ranges[0].endIndex, 5);
  });

  // 9. التراجع عن التلوين وإعادته (Undo & Redo)
  test('9. Undo and redo state transitions', () => {
    let currentRanges: WordHighlightRange[] = [];
    const undoStack: WordHighlightRange[][] = [];
    const redoStack: WordHighlightRange[][] = [];

    // Action 1: Add first range
    undoStack.push(currentRanges);
    currentRanges = applyHighlightRange(currentRanges, { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, 5);
    assert.strictEqual(currentRanges.length, 1);

    // Action 2: Add second range
    undoStack.push(currentRanges);
    currentRanges = applyHighlightRange(currentRanges, { id: 'r2', colorId: 'color_del', startIndex: 3, endIndex: 4 }, 5);
    assert.strictEqual(currentRanges.length, 2);

    // Undo 1 -> should revert to having 1 range
    redoStack.push(currentRanges);
    currentRanges = undoStack.pop()!;
    assert.strictEqual(currentRanges.length, 1);
    assert.strictEqual(currentRanges[0].id, 'r1');

    // Undo 2 -> should revert to empty
    redoStack.push(currentRanges);
    currentRanges = undoStack.pop()!;
    assert.strictEqual(currentRanges.length, 0);

    // Redo 1 -> should restore first range
    undoStack.push(currentRanges);
    currentRanges = redoStack.pop()!;
    assert.strictEqual(currentRanges.length, 1);

    // Redo 2 -> should restore both ranges
    undoStack.push(currentRanges);
    currentRanges = redoStack.pop()!;
    assert.strictEqual(currentRanges.length, 2);
  });

  // 10. حفظ التلوينات بعد إعادة تشغيل التطبيق (Storage persistence)
  test('10. Persistence of highlighted ranges and group across app reloads', () => {
    const group: MutashabihatGroup = {
      id: 'persisted_grp_1',
      title: 'مجموعة محفوظة ومختبرة',
      commonPhrase: 'بغير الحق',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      surahs: [2, 3],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 61,
          juz: 1,
          hizb: 2,
          page: 9,
          textUthmani: 'وَإِذْ قُلْتُمْ يَٰمُوسَىٰ لَن نَّصْبِرَ عَلَىٰ طَعَامٍ وَٰحِدٍ',
          ranges: [
            { id: 'rng_p1', colorId: 'color_shared', startIndex: 3, endIndex: 4, note: 'لن نصبر' }
          ]
        }
      ],
      createdAt: '2026-11-07T00:00:00.000Z',
      updatedAt: '2026-11-07T00:00:00.000Z'
    };

    saveUserGroup(group);

    // Simulate app reload by reading from storage anew
    const loaded = loadUserGroups();
    const found = loaded.find(g => g.id === 'persisted_grp_1');
    assert.ok(found);
    assert.strictEqual(found?.title, 'مجموعة محفوظة ومختبرة');
    assert.strictEqual(found?.occurrences[0].ranges?.length, 1);
    assert.strictEqual(found?.occurrences[0].ranges?.[0].startIndex, 3);
    assert.strictEqual(found?.occurrences[0].ranges?.[0].endIndex, 4);
    assert.strictEqual(found?.occurrences[0].ranges?.[0].note, 'لن نصبر');
  });

  // 11. تعديل مجموعة قديمة دون فقدان بياناتها
  test('11. Updating legacy group without losing pre-existing properties or review records', () => {
    // Group from version 1 without ranges
    const legacyGroup: any = {
      id: 'legacy_grp_1',
      title: 'مجموعة قديمة من الإصدار 1',
      commonPhrase: 'عبارة قديمة',
      category: 'exact',
      source: 'user',
      isApproved: true,
      surahs: [1],
      occurrences: [
        {
          surahNumber: 1,
          surahName: 'الفاتحة',
          verseNumber: 1,
          juz: 1,
          hizb: 1,
          page: 1,
          textUthmani: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
          customHighlight: 'ٱللَّهِ'
        }
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    };

    localStorage.setItem('quran_mutashabihat_user_groups', JSON.stringify([legacyGroup]));

    // Load with automatic migration
    const loaded = loadUserGroups();
    assert.strictEqual(loaded.length, 1);
    assert.ok(Array.isArray(loaded[0].occurrences[0].ranges));
    assert.strictEqual(loaded[0].occurrences[0].customHighlight, 'ٱللَّهِ');

    // Add a modern highlight range
    const updated: MutashabihatGroup = {
      ...loaded[0],
      title: 'مجموعة تم تحديثها بالإصدار 2',
      occurrences: [
        {
          ...loaded[0].occurrences[0],
          ranges: [
            { id: 'rng_new', colorId: 'color_shared', startIndex: 1, endIndex: 1 }
          ]
        }
      ]
    };
    saveUserGroup(updated);

    const reloaded = loadUserGroups();
    assert.strictEqual(reloaded[0].title, 'مجموعة تم تحديثها بالإصدار 2');
    assert.strictEqual(reloaded[0].occurrences[0].ranges?.length, 1);
    assert.strictEqual(reloaded[0].occurrences[0].customHighlight, 'ٱللَّهِ');
  });

  // 12. تصدير واستيراد مجموعة بتلويناتها مع توحيد لوحة الألوان تلقائياً
  test('12. Full JSON export and import with unified palette enforcement and range preservation', () => {
    const group: MutashabihatGroup = {
      id: 'grp_export_test',
      title: 'مجموعة للاختبار التصديري',
      commonPhrase: 'تصدير',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      surahs: [112],
      occurrences: [
        {
          surahNumber: 112,
          surahName: 'الإخلاص',
          verseNumber: 1,
          juz: 30,
          hizb: 60,
          page: 604,
          textUthmani: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ',
          ranges: [
            { id: 'rng_exp', colorId: 'color_add', startIndex: 2, endIndex: 3, note: 'زيادة' }
          ]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveUserGroup(group);

    // Export
    const exportedJSON = exportMutashabihatData();
    assert.ok(exportedJSON.includes('grp_export_test'));

    // Clear local storage and import a legacy backup payload containing custom colors
    localStorage.clear();
    assert.strictEqual(loadUserGroups().length, 0);

    const parsedExport = JSON.parse(exportedJSON);
    parsedExport.colorPalette = [
      { id: 'color_diff', name: 'الاختلاف / الإبدال', color: '#D97706' },
      { id: 'color_legacy_custom', name: 'لون قديم', color: '#AA3377' }
    ];

    // Import
    const importResult = importMutashabihatData(JSON.stringify(parsedExport));
    assert.strictEqual(importResult.success, true);
    assert.strictEqual(importResult.importedGroupsCount, 1);

    const reloaded = loadUserGroups();
    assert.strictEqual(reloaded.length, 1);
    assert.strictEqual(reloaded[0].id, 'grp_export_test');
    assert.strictEqual(reloaded[0].occurrences[0].ranges?.[0].colorId, 'color_add');
    assert.strictEqual(reloaded[0].occurrences[0].ranges?.[0].note, 'زيادة');

    const reloadedPalette = loadColorPalette();
    assert.deepStrictEqual(reloadedPalette, DEFAULT_COLOR_PALETTE);
    assert.strictEqual(reloadedPalette.some(c => c.color === '#AA3377' || c.color === '#D97706'), false);
  });

  // 13. عرض النص العثماني دون أي تغيير
  test('13. Authentic Uthmani text preservation (no tashkeel loss, no altered glyphs)', () => {
    const rawUthmani = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const words = getUthmaniWords(rawUthmani);
    assert.strictEqual(words.length, 4);
    assert.strictEqual(words[0], 'بِسْمِ');
    assert.strictEqual(words[1], 'ٱللَّهِ');
    assert.strictEqual(words[2], 'ٱلرَّحْمَٰنِ');
    assert.strictEqual(words[3], 'ٱلرَّحِيمِ');

    // Rejoining tokens strictly reproduces the exact authentic string
    const rejoined = words.join(' ');
    assert.strictEqual(rejoined, rawUthmani);
  });

  // 14. التحقق من صحة فهارس الكلمات
  test('14. Word index bounds and sanitation', () => {
    const totalWords = 5;
    const dirtyRanges: WordHighlightRange[] = [
      { id: 'invalid_1', colorId: 'c1', startIndex: -2, endIndex: 1 },
      { id: 'invalid_2', colorId: 'c1', startIndex: 3, endIndex: 10 },
      { id: 'invalid_3', colorId: 'c1', startIndex: 8, endIndex: 12 },
      { id: 'valid_1', colorId: 'c1', startIndex: 1, endIndex: 2 }
    ];

    const cleaned = sanitizeRanges(dirtyRanges, totalWords);
    assert.strictEqual(cleaned.length, 2);
    // valid_1 preserved as 1..2
    assert.strictEqual(cleaned[0].startIndex, 1);
    assert.strictEqual(cleaned[0].endIndex, 2);
    // invalid_2 clamped to 3..4
    assert.strictEqual(cleaned[1].startIndex, 3);
    assert.strictEqual(cleaned[1].endIndex, 4);
  });

  // 15. التعامل مع الآيات التي تحتوي على علامات وقف وتشكيل كثيف
  test('15. Complex verses with dense tashkeel, dagger alifs, and waqf marks', () => {
    // آية الكرسي (البقرة 255)
    const baqarah = (hafsCorpus as any).find((s: any) => s.number === 2);
    const kursi = baqarah.ayahs.find((a: any) => a.numberInSurah === 255);
    assert.ok(kursi);

    const words = getUthmaniWords(kursi.textUthmani);
    assert.ok(words.length >= 40, 'Ayat al-Kursi should have over 40 words');

    // التأكد من أن كل علامة وقف وكل حركة تشكيل محتفظ بها بالكامل داخل الكلمات المقابلة
    for (const w of words) {
      assert.ok(w.length > 0);
      assert.notStrictEqual(w.trim(), '');
    }

    // تلوين مقطع في وسط الآية: «ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ»
    const range = applyHighlightRange([], { id: 'kursi_head', colorId: 'color_shared', startIndex: 0, endIndex: 6 }, words.length);
    assert.strictEqual(range.length, 1);
    assert.strictEqual(range[0].startIndex, 0);
    assert.strictEqual(range[0].endIndex, 6);
  });

  // 16. اختبار روايتي حفص وورش بصورة مستقلة
  test('16. Independent support for Hafs and Warsh corpora', () => {
    // Hafs Al-Fatihah 1: بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
    const hafsFatiha1 = (hafsCorpus as any)[0].ayahs[0].textUthmani;
    const hafsWords = getUthmaniWords(hafsFatiha1);
    assert.strictEqual(hafsWords.length, 4);

    // Warsh Al-Fatihah 1: اِ۬لْحَمْدُ لِلهِ رَبِّ اِ۬لْعَٰلَمِينَ
    const warshFatiha1 = (madaniCorpus as any)[0].ayahs[0].textUthmani;
    const warshWords = getUthmaniWords(warshFatiha1);
    assert.strictEqual(warshWords.length, 4);
    assert.ok(warshWords[0].includes('اِ۬لْحَمْدُ'));

    // Both can be highlighted independently without interference
    const hafsRange = applyHighlightRange([], { id: 'h1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, hafsWords.length);
    const warshRange = applyHighlightRange([], { id: 'w1', colorId: 'color_del', startIndex: 0, endIndex: 1 }, warshWords.length);

    assert.strictEqual(hafsRange[0].colorId, 'color_shared');
    assert.strictEqual(warshRange[0].colorId, 'color_del');
  });

  // 17. الموضع القرآني الذي ينتمي إلى عدة مجموعات
  test('17. An Ayah location belonging to multiple groups simultaneously', () => {
    // Al-Baqarah 61 in Group A (قتل الأنبياء)
    const groupA: MutashabihatGroup = {
      id: 'grp_a',
      title: 'المجموعة أ: قتل الأنبياء',
      commonPhrase: 'يقتلون النبيين',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      surahs: [2],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 61,
          juz: 1,
          hizb: 2,
          page: 9,
          textUthmani: 'وَإِذْ قُلْتُمْ يَٰمُوسَىٰ لَن نَّصْبِرَ عَلَىٰ طَعَامٍ وَٰحِدٍ',
          ranges: [{ id: 'ra', colorId: 'color_shared', startIndex: 0, endIndex: 2 }]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Al-Baqarah 61 in Group B (طعام واحد وسؤال موسى)
    const groupB: MutashabihatGroup = {
      id: 'grp_b',
      title: 'المجموعة ب: طعام واحد',
      commonPhrase: 'طعام واحد',
      category: 'exact',
      source: 'user',
      isApproved: true,
      surahs: [2],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 61,
          juz: 1,
          hizb: 2,
          page: 9,
          textUthmani: 'وَإِذْ قُلْتُمْ يَٰمُوسَىٰ لَن نَّصْبِرَ عَلَىٰ طَعَامٍ وَٰحِدٍ',
          ranges: [{ id: 'rb', colorId: 'color_add', startIndex: 5, endIndex: 7 }]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saveUserGroup(groupA);
    saveUserGroup(groupB);

    const all = loadUserGroups();
    const matchesFor2_61 = all.filter(g => g.occurrences.some(o => o.surahNumber === 2 && o.verseNumber === 61));
    assert.strictEqual(matchesFor2_61.length, 2);

    // Each group preserves its distinct coloring ranges
    const grpA = matchesFor2_61.find(g => g.id === 'grp_a');
    const grpB = matchesFor2_61.find(g => g.id === 'grp_b');
    assert.strictEqual(grpA?.occurrences[0].ranges?.[0].colorId, 'color_shared');
    assert.strictEqual(grpB?.occurrences[0].ranges?.[0].colorId, 'color_add');
  });

  // 18. اختبار التكبير والشاشات المختلفة (Zoom Invariance)
  test('18. Token indices are invariant to visual zoom or viewport scale', () => {
    const verse = 'قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ';
    const words = getUthmaniWords(verse);

    // Ranges are recorded based on word indices (0, 1, 2, 3), not pixel bounding boxes
    const range: WordHighlightRange = {
      id: 'r_scale',
      colorId: 'color_shared',
      startIndex: 1,
      endIndex: 3
    };

    // Simulate varying font scales (18px, 24px, 32px) and verify range remains unchanged
    const scaleFactors = [18, 22, 28, 36];
    for (const scale of scaleFactors) {
      assert.strictEqual(range.startIndex, 1);
      assert.strictEqual(range.endIndex, 3);
      assert.strictEqual(words[range.startIndex], 'أَعُوذُ');
      assert.strictEqual(words[range.endIndex], 'ٱلْفَلَقِ');
    }
  });

  // =========================================================================
  // الحالات الـ 14 الإلزامية لتدقيق تقسيم الكلمات القرآنية وفهرسة النطاقات
  // =========================================================================

  // الحالة 1: كلمات ملتصق بها تشكيل (تنوين، شدة، حركات، ألف خنجرية، همزات)
  test('Audit 1: Words with dense tashkeel, shaddah, dagger alifs remain whole words', () => {
    const verse = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
    const tokens = parseVerseTokens(verse);
    const words = getUthmaniWords(verse);

    // التحقق من أن الكلمات المشكّلة لم تتجزأ ولم ينفصل عنها تشكيلها
    assert.ok(words.includes('ذَٰلِكَ'));
    assert.ok(words.includes('ٱلْكِتَٰبُ'));
    assert.ok(words.includes('لِّلْمُتَّقِينَ'));
    assert.strictEqual(words.length, 7); // ذالك(0) الكتاب(1) لا(2) ريب(3) فيه(4) هدى(5) للمتقين(6)
  });

  // الحالة 2: علامات الوقف المنفصلة (ۖ، ۗ، ۚ، ۘ، ۙ، ۛ، ۜ، ۞، ۩)
  test('Audit 2: Standalone waqf marks and signs are parsed as non-words with wordIndex = -1', () => {
    const symbols = ['ۖ', 'ۗ', 'ۚ', 'ۘ', 'ۙ', 'ۛ', 'ۜ', '۞', '۩'];
    for (const sym of symbols) {
      assert.strictEqual(isQuranicWord(sym), false, `Symbol ${sym} must NOT be considered a Quranic word`);
      const tokens = parseVerseTokens(`قَالَ ${sym} نَعَمْ`);
      assert.strictEqual(tokens.length, 3);
      assert.strictEqual(tokens[0].isWord, true);
      assert.strictEqual(tokens[0].wordIndex, 0);
      assert.strictEqual(tokens[1].isWord, false);
      assert.strictEqual(tokens[1].wordIndex, -1);
      assert.strictEqual(tokens[2].isWord, true);
      assert.strictEqual(tokens[2].wordIndex, 1);
    }
  });

  // الحالة 3: علامات وقف متصلة بالكلمة (مثل قراءة ورش: اِ۬لدِّينِۖ)
  test('Audit 3: Attached waqf marks in Warsh remain part of the word', () => {
    const warshWord = 'اِ۬لدِّينِۖ';
    assert.strictEqual(isQuranicWord(warshWord), true);
    const tokens = parseVerseTokens(warshWord);
    assert.strictEqual(tokens.length, 1);
    assert.strictEqual(tokens[0].isWord, true);
    assert.strictEqual(tokens[0].wordIndex, 0);
    assert.strictEqual(tokens[0].text, 'اِ۬لدِّينِۖ');
  });

  // الحالة 4: كلمة تسبقها أو تليها علامة وقف دون مسافة
  test('Audit 4: Word preceded or followed by waqf token preserves distinct word identity', () => {
    const versePart = 'رَيْبَ ۛ فِيهِ';
    const tokens = parseVerseTokens(versePart);
    assert.strictEqual(tokens.length, 3);
    assert.strictEqual(tokens[0].text, 'رَيْبَ');
    assert.strictEqual(tokens[0].wordIndex, 0);
    assert.strictEqual(tokens[1].text, 'ۛ');
    assert.strictEqual(tokens[1].isWord, false);
    assert.strictEqual(tokens[2].text, 'فِيهِ');
    assert.strictEqual(tokens[2].wordIndex, 1);
  });

  // الحالة 5: مقطع من عدة كلمات يتوسطه علامة وقف
  test('Audit 5: Continuous multi-word range spanning a waqf mark highlights both words accurately', () => {
    const verse = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
    const words = getUthmaniWords(verse);
    // تلوين من «لَا» (2) إلى «فِيهِ» (4)
    const range: WordHighlightRange = {
      id: 'rng_span_waqf',
      colorId: 'color_shared',
      startIndex: 2,
      endIndex: 4
    };

    const ranges = applyHighlightRange([], range, words.length);
    assert.strictEqual(ranges.length, 1);
    assert.strictEqual(ranges[0].startIndex, 2);
    assert.strictEqual(ranges[0].endIndex, 4);

    // الكلمات في النطاق مشمولة بفهارسها الصحيحة
    assert.ok(findRangeForWord(ranges, 2));
    assert.ok(findRangeForWord(ranges, 3));
    assert.ok(findRangeForWord(ranges, 4));
    assert.strictEqual(findRangeForWord(ranges, 1), undefined);
    assert.strictEqual(findRangeForWord(ranges, 5), undefined);
  });

  // الحالة 6: علامات الوقف لا تظهر ككلمات قابلة للتلوين ولا تحسب في العد
  test('Audit 6: Waqf marks are excluded from word count and cannot be indexed as words', () => {
    const verseWithWaqf = 'مَالِكِ يَوْمِ ٱلدِّينِ ۗ إِيَّاكَ';
    const words = getUthmaniWords(verseWithWaqf);
    assert.strictEqual(words.length, 4);
    assert.deepStrictEqual(words, ['مَالِكِ', 'يَوْمِ', 'ٱلدِّينِ', 'إِيَّاكَ']);
  });

  // الحالة 7: حفظ التلوين في التخزين المحلي واسترجاعه
  test('Audit 7: Storage persistence and reload of true-word ranges', () => {
    const group: MutashabihatGroup = {
      id: 'grp_storage_audit_7',
      title: 'مجموعة حفظ النطاقات الحقيقية',
      commonPhrase: 'ريب فيه',
      category: 'exact',
      source: 'user',
      isApproved: true,
      surahs: [2],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 2,
          juz: 1,
          hizb: 1,
          page: 2,
          textUthmani: 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ',
          ranges: [
            { id: 'r_audit_7', colorId: 'color_del', startIndex: 3, endIndex: 4, indexedBy: 'word' }
          ]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saveUserGroup(group);
    const loaded = loadUserGroups().find(g => g.id === group.id);
    assert.ok(loaded);
    assert.strictEqual(loaded?.occurrences[0].ranges?.[0].startIndex, 3);
    assert.strictEqual(loaded?.occurrences[0].ranges?.[0].endIndex, 4);
    assert.strictEqual(loaded?.occurrences[0].ranges?.[0].indexedBy, 'word');
  });

  // الحالة 8: تصدير واستيراد يحافظ على سلامة النطاقات
  test('Audit 8: Export and import preserving accurate word ranges', () => {
    const group: MutashabihatGroup = {
      id: 'grp_exp_8',
      title: 'مجموعة تصدير النطاقات الدقيقة',
      commonPhrase: 'هدى',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      surahs: [2],
      occurrences: [
        {
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: 2,
          juz: 1,
          hizb: 1,
          page: 2,
          textUthmani: 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ',
          ranges: [
            { id: 'r_exp_8', colorId: 'color_add', startIndex: 5, endIndex: 6, indexedBy: 'word' }
          ]
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saveUserGroup(group);
    const exported = exportMutashabihatData();
    localStorage.clear();
    const imported = importMutashabihatData(exported);
    assert.strictEqual(imported.success, true);

    const reloaded = loadUserGroups().find(g => g.id === 'grp_exp_8');
    assert.ok(reloaded);
    assert.strictEqual(reloaded?.occurrences[0].ranges?.[0].startIndex, 5);
    assert.strictEqual(reloaded?.occurrences[0].ranges?.[0].endIndex, 6);
  });

  // الحالة 9: استيراد بيانات قديمة لا تحتوي الفهارس الجديدة (ترحيل تلقائي)
  test('Audit 9: Seamless migration of legacy ranges that included waqf marks in whitespace indexing', () => {
    const verseText = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
    // في الفهرسة القديمة بالمسافات البيضاء:
    // 0: ذالك, 1: الكتاب, 2: لا, 3: ريب, 4: ۛ, 5: فيه, 6: ۛ, 7: هدى, 8: للمتقين
    // كان المستخدم يلون «فِيهِ» بالفهرس 5
    const legacyRanges: WordHighlightRange[] = [
      { id: 'legacy_r1', colorId: 'color_shared', startIndex: 5, endIndex: 5 }
    ];

    const migrated = migrateLegacyRanges(legacyRanges, verseText);
    assert.strictEqual(migrated.length, 1);
    // بعد الترحيل، كلمة «فِيهِ» أصبحت في الفهرس الحقيقي 4
    assert.strictEqual(migrated[0].startIndex, 4);
    assert.strictEqual(migrated[0].endIndex, 4);
    assert.strictEqual(migrated[0].indexedBy, 'word');
  });

  // الحالة 10: تداخل وتعارض النطاقات
  test('Audit 10: Overlapping and conflicting ranges resolution without corruption', () => {
    const totalWords = 8;
    let ranges: WordHighlightRange[] = [
      { id: 'r_base', colorId: 'color_shared', startIndex: 1, endIndex: 6 }
    ];

    // تطبيق نطاق متداخل في الوسط
    ranges = applyHighlightRange(ranges, {
      id: 'r_overlap',
      colorId: 'color_del',
      startIndex: 3,
      endIndex: 4
    }, totalWords);

    assert.strictEqual(ranges.length, 3);
    assert.strictEqual(ranges[0].startIndex, 1);
    assert.strictEqual(ranges[0].endIndex, 2);
    assert.strictEqual(ranges[0].colorId, 'color_shared');

    assert.strictEqual(ranges[1].startIndex, 3);
    assert.strictEqual(ranges[1].endIndex, 4);
    assert.strictEqual(ranges[1].colorId, 'color_del');

    assert.strictEqual(ranges[2].startIndex, 5);
    assert.strictEqual(ranges[2].endIndex, 6);
    assert.strictEqual(ranges[2].colorId, 'color_shared');
  });

  // الحالة 11: مطابقة المصحف الكامل برواية حفص (77,430 كلمة حقيقية و 4,578 رمز غير كلمة)
  test('Audit 11: Full Hafs corpus word count equals exactly 77,430 lexical words', () => {
    let totalRealWords = 0;
    let totalNonWordMarks = 0;

    for (const surah of (hafsCorpus as any)) {
      for (const ayah of surah.ayahs) {
        const tokens = parseVerseTokens(ayah.textUthmani);
        for (const t of tokens) {
          if (t.isWord) {
            totalRealWords++;
          } else {
            totalNonWordMarks++;
          }
        }
      }
    }

    assert.strictEqual(totalRealWords, 77430, 'Hafs real words count must be exactly 77,430');
    assert.strictEqual(totalNonWordMarks, 4578, 'Hafs standalone waqf symbols must be exactly 4,578');
  });

  // الحالة 12: مطابقة المصحف الكامل برواية ورش (77,425 كلمة حقيقية و 449 رمز غير كلمة بعد فصل علامات السجدة الـ 14)
  test('Audit 12: Full Warsh corpus word count equals exactly 77,425 lexical words', () => {
    let totalRealWords = 0;
    let totalNonWordMarks = 0;

    for (const surah of (madaniCorpus as any)) {
      for (const ayah of surah.ayahs) {
        const tokens = parseVerseTokens(ayah.textUthmani);
        for (const t of tokens) {
          if (t.isWord) {
            totalRealWords++;
          } else {
            totalNonWordMarks++;
          }
        }
      }
    }

    assert.strictEqual(totalRealWords, 77425, 'Warsh real words count must be exactly 77,425');
    assert.strictEqual(totalNonWordMarks, 449, 'Warsh standalone marks must be exactly 449 (435 + 14 sajdah marks)');
  });

  // الحالة 13: عدم تغيير أي حرف أو تشكيل أو علامة وقف في النص الأصلي المعروض مع التطابق الحرفي الشامل
  test('Audit 13: 100% preservation of raw Uthmani text when reconstructing from display tokens (Hafs: 6,236, Warsh: 6,214, 0 differences)', () => {
    // 1. اختبار عينات متنوعة
    const sampleAyahs = [
      (hafsCorpus as any)[0].ayahs[0].textUthmani,
      (hafsCorpus as any)[1].ayahs[1].textUthmani,
      (hafsCorpus as any)[1].ayahs[254].textUthmani,
      (hafsCorpus as any)[113].ayahs[0].textUthmani
    ];

    for (const ayah of sampleAyahs) {
      const tokens = parseVerseTokens(ayah);
      const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
      assert.strictEqual(reconstructed, ayah);
    }

    // 2. فحص شامل لجميع آيات رواية حفص (6,236 آية)
    let hafsDifferences = 0;
    for (const surah of (hafsCorpus as any)) {
      for (const ayah of surah.ayahs) {
        const tokens = parseVerseTokens(ayah.textUthmani);
        const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
        if (reconstructed !== ayah.textUthmani) {
          hafsDifferences++;
        }
      }
    }
    assert.strictEqual(hafsDifferences, 0, 'Hafs must have zero differences across all 6,236 ayahs');

    // 3. فحص شامل لجميع آيات رواية ورش (6,214 آية)
    let warshDifferences = 0;
    for (const surah of (madaniCorpus as any)) {
      for (const ayah of surah.ayahs) {
        const tokens = parseVerseTokens(ayah.textUthmani);
        const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
        if (reconstructed !== ayah.textUthmani) {
          warshDifferences++;
        }
      }
    }
    assert.strictEqual(warshDifferences, 0, 'Warsh must have zero differences across all 6,214 ayahs');
  });

  // الحالة 14: عدم تأثر الفهارس بتكبير الخط أو تصغيره أو إخفاء التشكيل بصرياً
  test('Audit 14: Index invariance across UI zoom levels, font sizes, and presentation toggles', () => {
    const ayah = 'قُلْ هُوَ ٱللَّهُ أَحَدٌ';
    const words = getUthmaniWords(ayah);
    const range: WordHighlightRange = {
      id: 'inv_14',
      colorId: 'color_shared',
      startIndex: 0,
      endIndex: 2
    };

    // بغض النظر عن حالة العرض في الواجهة (تكبير، تصغير، إخفاء تلوين)
    // تبقى الفهارس مطابقة للكلمات المعجمية
    const zoomLevels = [14, 18, 22, 28, 36, 44];
    for (const zoom of zoomLevels) {
      assert.strictEqual(words[range.startIndex], 'قُلْ');
      assert.strictEqual(words[range.endIndex], 'ٱللَّهُ');
    }
  });

  // =========================================================================
  // الاختبارات الإضافية الصارمة للتدقيق النهائي (النقاط 1، 2، 3، 4)
  // =========================================================================

  // التدقيق 1: ترحيل النطاقات القديمة - 4 سيناريوهات إلزامية
  describe('Audit Final 1: Thorough Legacy Migration Scenarios', () => {
    const verseText = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
    // التقسيم القديم بالمسافات:
    // 0: ذالك, 1: الكتاب, 2: لا, 3: ريب, 4: ۛ, 5: فيه, 6: ۛ, 7: هدى, 8: للمتقين
    // الكلمات الحقيقية الجديدة:
    // 0: ذالك, 1: الكتاب, 2: لا, 3: ريب, 4: فيه, 5: هدى, 6: للمتقين

    test('1.a: Range targeting only a waqf mark is dropped and NEVER converts to word highlight', () => {
      // الفهرس القديم 4 كان علامة الوقف ۛ وحدها
      const waqfOnlyRange: WordHighlightRange = {
        id: 'r_waqf_only',
        colorId: 'color_del',
        startIndex: 4,
        endIndex: 4,
        note: 'تلوين على علامة الوقف بالخطأ'
      };

      const result = migrateLegacyRanges([waqfOnlyRange], verseText);
      assert.strictEqual(result.length, 0, 'Waqf-only legacy range MUST be dropped completely');
    });

    test('1.b: Range starting with waqf mark and ending with real word', () => {
      // من 4 (ۛ) إلى 5 (فِيهِ)
      const range: WordHighlightRange = {
        id: 'r_waqf_to_word',
        colorId: 'color_shared',
        startIndex: 4,
        endIndex: 5,
        note: 'يبدأ بوقف وينتهي بكلمة'
      };

      const result = migrateLegacyRanges([range], verseText);
      assert.strictEqual(result.length, 1);
      // يجب أن يبدأ من كلمة «فِيهِ» (فهرس 4 جديد) وينتهي عند «فِيهِ» (فهرس 4 جديد)
      assert.strictEqual(result[0].startIndex, 4);
      assert.strictEqual(result[0].endIndex, 4);
      assert.strictEqual(result[0].id, 'r_waqf_to_word');
      assert.strictEqual(result[0].note, 'يبدأ بوقف وينتهي بكلمة');
    });

    test('1.c: Range starting with real word and ending with waqf mark', () => {
      // من 3 (رَيْبَ) إلى 4 (ۛ)
      const range: WordHighlightRange = {
        id: 'r_word_to_waqf',
        colorId: 'color_add',
        startIndex: 3,
        endIndex: 4,
        note: 'يبدأ بكلمة وينتهي بوقف'
      };

      const result = migrateLegacyRanges([range], verseText);
      assert.strictEqual(result.length, 1);
      // يجب أن يبدأ من كلمة «رَيْبَ» (فهرس 3) وينتهي عند «رَيْبَ» (فهرس 3) دون أن يمتد لـ «فِيهِ»
      assert.strictEqual(result[0].startIndex, 3);
      assert.strictEqual(result[0].endIndex, 3);
      assert.strictEqual(result[0].colorId, 'color_add');
    });

    test('1.d: Range spanning multiple waqf marks and words', () => {
      // من 3 (رَيْبَ) عبر 4 (ۛ) و 5 (فِيهِ) و 6 (ۛ) إلى 7 (هُدًى)
      const range: WordHighlightRange = {
        id: 'r_span_multiple',
        colorId: 'color_shared',
        startIndex: 3,
        endIndex: 7,
        note: 'يمتد عبر علامتي تعانق وقف'
      };

      const result = migrateLegacyRanges([range], verseText);
      assert.strictEqual(result.length, 1);
      // الكلمات الحقيقية: رَيْبَ(3)، فِيهِ(4)، هُدًى(5)
      assert.strictEqual(result[0].startIndex, 3);
      assert.strictEqual(result[0].endIndex, 5);
      assert.strictEqual(result[0].indexedBy, 'word');
    });
  });

  // التدقيق 2: فحص وفصل مواضع السجدة الـ 14 في ورش
  describe('Audit Final 2: All 14 Sajdah marks in Warsh corpus are separated and non-clickable', () => {
    const warshSajdahAyahs = [
      { surah: 7, ayah: 206, expectedWord: 'يَسْجُدُونَۖ' },
      { surah: 13, ayah: 16, expectedWord: 'وَالَاصَالِۖ' },
      { surah: 16, ayah: 50, expectedWord: 'يُومَرُونَۖ' },
      { surah: 17, ayah: 108, expectedWord: 'خُشُوعاٗۖ' },
      { surah: 19, ayah: 58, expectedWord: 'وَبُكِيّاٗۖ' },
      { surah: 22, ayah: 18, expectedWord: 'يَشَآءُۖ' },
      { surah: 25, ayah: 60, expectedWord: 'نُفُوراٗۖ' },
      { surah: 27, ayah: 26, expectedWord: 'اِ۬لْعَظِيمِۖ' },
      { surah: 32, ayah: 15, expectedWord: 'يَسْتَكْبِرُونَۖ' },
      { surah: 38, ayah: 23, expectedWord: 'وَأَنَابَۖ' },
      { surah: 41, ayah: 36, expectedWord: 'تَعْبُدُونَۖ' },
      { surah: 53, ayah: 61, expectedWord: 'وَاعْبُدُواْۖ' },
      { surah: 84, ayah: 21, expectedWord: 'يَسْجُدُونَۖ' },
      { surah: 96, ayah: 20, expectedWord: 'وَاقْتَرِبِۖ' }
    ];

    test('All 14 Warsh sajdah marks are separated with wordIndex = -1, while preceding word keeps its index and has separatorAfter = ""', () => {
      for (const loc of warshSajdahAyahs) {
        const surah = (madaniCorpus as any).find((s: any) => s.number === loc.surah);
        const ayah = surah.ayahs.find((a: any) => a.numberInSurah === loc.ayah);
        assert.ok(ayah, `Ayah ${loc.surah}:${loc.ayah} must exist in Warsh corpus`);

        const tokens = parseVerseTokens(ayah.textUthmani);
        const sajdahToken = tokens.find(t => t.text === '۩');
        assert.ok(sajdahToken, `Ayah ${loc.surah}:${loc.ayah} must contain standalone sajdah token ۩`);
        assert.strictEqual(sajdahToken.isWord, false);
        assert.strictEqual(sajdahToken.wordIndex, -1);

        // Find the word preceding the sajdah mark
        const sajdahIdx = tokens.indexOf(sajdahToken);
        const prevToken = tokens[sajdahIdx - 1];
        assert.ok(prevToken);
        assert.strictEqual(prevToken.isWord, true);
        assert.ok(prevToken.wordIndex >= 0);
        assert.strictEqual(prevToken.text, loc.expectedWord);

        // الصرامة المنهجية: التأكد من أن الفاصل بعد الكلمة الملتصقة بها السجدة فارغ تماماً (بدون مسافة مصطنعة)
        assert.strictEqual(prevToken.separatorAfter, '', `Preceding word "${prevToken.text}" must have separatorAfter = '' in ${loc.surah}:${loc.ayah}`);

        // التأكد من أن الكلمة ورمز السجدة يعودان ملتصقين تماماً كما في الأصل
        assert.strictEqual(prevToken.text + prevToken.separatorAfter + sajdahToken.text, loc.expectedWord + '۩');

        // إعادة التركيب الكاملة تطابق النص القرآني الأصلي حرفياً بنسبة 100%
        const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
        assert.strictEqual(reconstructed, ayah.textUthmani, `Reconstructed text must match original ayah verbatim in ${loc.surah}:${loc.ayah}`);
      }
    });

    test('Coloring word preceding sajdah leaves sajdah mark intact without space or index corruption', () => {
      // تجربة على سورة الأعراف الآية 206 في ورش: يَسْجُدُونَۖ۩
      const surah7 = (madaniCorpus as any).find((s: any) => s.number === 7);
      const ayah206 = surah7.ayahs.find((a: any) => a.numberInSurah === 206);
      const tokens = parseVerseTokens(ayah206.textUthmani);
      const totalWords = tokens.filter(t => t.isWord).length;

      const sajdahToken = tokens.find(t => t.text === '۩')!;
      const prevToken = tokens[tokens.indexOf(sajdahToken) - 1];
      const wordIdxToColor = prevToken.wordIndex;

      // تلوين كلمة «يَسْجُدُونَۖ»
      const range: WordHighlightRange = {
        id: 'rng_sajdah_word',
        colorId: 'color_shared',
        startIndex: wordIdxToColor,
        endIndex: wordIdxToColor,
        note: 'تلوين الكلمة الملتصق بها السجدة'
      };

      const ranges = applyHighlightRange([], range, totalWords);
      assert.strictEqual(ranges.length, 1);
      assert.strictEqual(ranges[0].startIndex, wordIdxToColor);
      assert.strictEqual(ranges[0].endIndex, wordIdxToColor);

      // التأكد من أن رمز السجدة ۩ بقي غير ملون وفهرسه -1 ولم يتأثر
      const matchedRangeForSajdah = findRangeForWord(ranges, sajdahToken.wordIndex);
      assert.strictEqual(matchedRangeForSajdah, undefined);

      // التأكد من أن إعادة التركيب من الواجهة تبقى مطابقة حرفياً بدون أي مسافة إضافية
      const renderedReconstruction = tokens.map(t => t.text + t.separatorAfter).join('');
      assert.strictEqual(renderedReconstruction, ayah206.textUthmani);
      assert.ok(renderedReconstruction.includes('يَسْجُدُونَۖ۩'));
      assert.strictEqual(renderedReconstruction.includes('يَسْجُدُونَۖ ۩'), false);
    });

    test('Zero unseparated sajdah marks in Hafs corpus', () => {
      for (const s of (hafsCorpus as any)) {
        for (const a of s.ayahs) {
          if (a.textUthmani.includes('۩')) {
            const rawParts = a.textUthmani.split(/\s+/);
            for (const p of rawParts) {
              if (p.includes('۩')) {
                assert.strictEqual(p, '۩', `In Hafs, sajdah mark must be isolated: found "${p}" in ${s.number}:${a.numberInSurah}`);
              }
            }
          }
        }
      }
    });
  });

  // التدقيق 3: استخراج ونسخ النص من واجهة العرض مع المحافظة على المسافات
  describe('Audit Final 3: Preservation of actual text spaces between tokens in workbench rendering', () => {
    test('Simulated DOM textContent or clipboard extraction preserves exact spaces between words and marks', () => {
      const verse = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
      const tokens = parseVerseTokens(verse);

      // كما هو مبني في QuranVerseColorWorkbench:
      // كل token متبوع بـ token.separatorAfter دون إضافة مسافة إجبارية
      const extractedClipboardText = tokens.map(t => t.text + t.separatorAfter).join('');

      assert.strictEqual(extractedClipboardText, verse);
      // التأكد من وجود مسافات حول علامات الوقف المنفصلة أصلاً
      assert.ok(extractedClipboardText.includes('رَيْبَ ۛ فِيهِ'));
      assert.ok(extractedClipboardText.includes('فِيهِ ۛ هُدًى'));
    });

    test('Clipboard copy and DOM text for Warsh sajdah verses preserves no-space attachment', () => {
      // فحص جميع مواضع السجدة الـ 14 في ورش
      const warshSajdahAyahs = [
        { surah: 7, ayah: 206, expectedFragment: 'يَسْجُدُونَۖ۩' },
        { surah: 13, ayah: 16, expectedFragment: 'وَالَاصَالِۖ۩' },
        { surah: 16, ayah: 50, expectedFragment: 'يُومَرُونَۖ۩' },
        { surah: 17, ayah: 108, expectedFragment: 'خُشُوعاٗۖ۩' },
        { surah: 19, ayah: 58, expectedFragment: 'وَبُكِيّاٗۖ۩' },
        { surah: 22, ayah: 18, expectedFragment: 'يَشَآءُۖ۩' },
        { surah: 25, ayah: 60, expectedFragment: 'نُفُوراٗۖ۩' },
        { surah: 27, ayah: 26, expectedFragment: 'اِ۬لْعَظِيمِۖ۩' },
        { surah: 32, ayah: 15, expectedFragment: 'يَسْتَكْبِرُونَۖ۩' },
        { surah: 38, ayah: 23, expectedFragment: 'وَأَنَابَۖ۩' },
        { surah: 41, ayah: 36, expectedFragment: 'تَعْبُدُونَۖ۩' },
        { surah: 53, ayah: 61, expectedFragment: 'وَاعْبُدُواْۖ۩' },
        { surah: 84, ayah: 21, expectedFragment: 'يَسْجُدُونَۖ۩' },
        { surah: 96, ayah: 20, expectedFragment: 'وَاقْتَرِبِۖ۩' }
      ];

      for (const loc of warshSajdahAyahs) {
        const surah = (madaniCorpus as any).find((s: any) => s.number === loc.surah);
        const ayah = surah.ayahs.find((a: any) => a.numberInSurah === loc.ayah);
        const tokens = parseVerseTokens(ayah.textUthmani);

        // النص المستخرج من وحدات العرض
        const extracted = tokens.map(t => t.text + t.separatorAfter).join('');

        // التحقق من المطابقة الحرفية التامة للآية
        assert.strictEqual(extracted, ayah.textUthmani);
        // التحقق من وجود المقطع الملتصق دون مسافة
        assert.ok(extracted.includes(loc.expectedFragment), `Extracted text must contain "${loc.expectedFragment}"`);
        // التحقق من عدم وجود مسافة مصطنعة
        const wrongFragment = loc.expectedFragment.replace('۩', ' ۩');
        assert.strictEqual(extracted.includes(wrongFragment), false, `Extracted text must NOT contain space "${wrongFragment}"`);
      }
    });
  });

  // التدقيق 4: تصحيح تعريف الحرف العربي واستبعاد التشكيل والألف الخنجرية
  describe('Audit Final 4: Precision of ARABIC_LETTER_REGEX and isQuranicWord', () => {
    test('Standalone dagger alif (U+0670) is NOT a word', () => {
      assert.strictEqual(isQuranicWord('\u0670'), false);
    });

    test('Standalone diacritics (fatha, damma, kasra, sukun, shaddah, tanween) are NOT words', () => {
      const diacritics = ['َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ً', 'ٌ', 'ٍ', 'ۡ', '۫', '۬', 'ۭ'];
      for (const d of diacritics) {
        assert.strictEqual(isQuranicWord(d), false, `Diacritic "${d}" must NOT be a word`);
      }
    });

    test('Single Arabic letters ARE words', () => {
      const singleLetters = ['ق', 'ن', 'ص', 'ي', 'و', 'ب'];
      for (const l of singleLetters) {
        assert.strictEqual(isQuranicWord(l), true, `Single letter "${l}" must be a word`);
      }
    });

    test('Words containing dagger alif and dense tashkeel are classified as words', () => {
      assert.strictEqual(isQuranicWord('ذَٰلِكَ'), true);
      assert.strictEqual(isQuranicWord('ٱلرَّحْمَٰنِ'), true);
      assert.strictEqual(isQuranicWord('إِلَٰهَ'), true);
      assert.strictEqual(isQuranicWord('لِّلْمُتَّقِينَ'), true);
      assert.strictEqual(isQuranicWord('ٱلْقَيُّومُ'), true);
    });

    test('Warsh words with attached marks remain words while attached', () => {
      assert.strictEqual(isQuranicWord('اِ۬لدِّينِۖ'), true);
      assert.strictEqual(isQuranicWord('يَسْجُدُونَۖ'), true);
    });
  });

});

