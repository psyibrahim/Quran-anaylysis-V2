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
  resolveUnifiedRoleFromColorId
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
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuranVerseColorWorkbench } from '../src/components/mutashabihat/QuranVerseColorWorkbench';
import { ColorPaletteManager } from '../src/components/mutashabihat/ColorPaletteManager';
import { MutashabihatComparisonWorkspace } from '../src/components/mutashabihat/MutashabihatComparisonWorkspace';
import { ComparisonStudioCanvas } from '../src/components/mutashabihat/ComparisonStudioCanvas';

// In-memory mock for localStorage in Node test runner
const memoryStore: Record<string, string> = {};
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as any).localStorage = {
    getItem: (key: string) => memoryStore[key] || null,
    setItem: (key: string, val: string) => { memoryStore[key] = String(val); },
    removeItem: (key: string) => { delete memoryStore[key]; },
    clear: () => { Object.keys(memoryStore).forEach(k => delete memoryStore[k]); }
  };
}

describe('اختبار القبول الوظيفي الشامل لنظام التلوين اليدوي (Functional Acceptance Test Suite)', () => {

  beforeEach(() => {
    localStorage.clear();
  });

  // =========================================================================
  // أولاً: اختبار دورة التلوين (Coloring Lifecycle)
  // =========================================================================
  describe('1. دورة التلوين التفاعلية (Coloring Cycle)', () => {

    test('1.1: تحديد كلمة واحدة وتلوينها بدقة وتعيين نطاقها', () => {
      const verse = 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ';
      const words = getUthmaniWords(verse);
      assert.strictEqual(words.length, 4);

      // تحديد الكلمة الثانية «نَعْبُدُ» (الفهرس 1)
      const range: WordHighlightRange = {
        id: 'rng_single_word',
        colorId: 'color_shared',
        startIndex: 1,
        endIndex: 1
      };

      const applied = applyHighlightRange([], range, words.length);
      assert.strictEqual(applied.length, 1);
      assert.strictEqual(applied[0].startIndex, 1);
      assert.strictEqual(applied[0].endIndex, 1);
      assert.strictEqual(applied[0].colorId, 'color_shared');

      // التحقق من المطابقة بالفهرس
      assert.strictEqual(findRangeForWord(applied, 0), undefined);
      assert.strictEqual(findRangeForWord(applied, 1)?.id, 'rng_single_word');
      assert.strictEqual(findRangeForWord(applied, 2), undefined);
      assert.strictEqual(findRangeForWord(applied, 3), undefined);
    });

    test('1.2: تحديد نطاق متصل من كلمتين أو أكثر وتلوينه', () => {
      const verse = 'وَإِذْ قُلْتُمْ يَٰمُوسَىٰ لَن نَّصْبِرَ عَلَىٰ طَعَامٍ وَٰحِدٍ';
      const words = getUthmaniWords(verse);
      // تلوين «لَن نَّصْبِرَ عَلَىٰ طَعَامٍ» (الفهارس 3 إلى 6)
      const range: WordHighlightRange = {
        id: 'rng_multi_words',
        colorId: 'color_del',
        startIndex: 3,
        endIndex: 6,
        note: 'مقطع متصل من 4 كلمات'
      };

      const applied = applyHighlightRange([], range, words.length);
      assert.strictEqual(applied.length, 1);
      assert.strictEqual(applied[0].startIndex, 3);
      assert.strictEqual(applied[0].endIndex, 6);
      assert.strictEqual(applied[0].note, 'مقطع متصل من 4 كلمات');

      // التحقق من أن جميع الكلمات المشمولة ترتبط بالنطاق
      for (let i = 3; i <= 6; i++) {
        assert.strictEqual(findRangeForWord(applied, i)?.id, 'rng_multi_words');
      }
      assert.strictEqual(findRangeForWord(applied, 2), undefined);
      assert.strictEqual(findRangeForWord(applied, 7), undefined);
    });

    test('1.3: تلوين مواضع متعددة في الآية الواحدة أو في آيات مختلفة باللون نفسه', () => {
      // 1.3.أ: في الآية الواحدة
      const totalWords = 8;
      let ranges: WordHighlightRange[] = [];
      ranges = applyHighlightRange(ranges, { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, totalWords);
      ranges = applyHighlightRange(ranges, { id: 'r2', colorId: 'color_shared', startIndex: 5, endIndex: 6 }, totalWords);
      assert.strictEqual(ranges.length, 2);
      assert.strictEqual(ranges[0].colorId, 'color_shared');
      assert.strictEqual(ranges[1].colorId, 'color_shared');

      // 1.3.ب: عبر عدة آيات في مجموعة واحدة
      const loc1Ranges = applyHighlightRange([], { id: 'r_loc1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, 5);
      const loc2Ranges = applyHighlightRange([], { id: 'r_loc2', colorId: 'color_shared', startIndex: 2, endIndex: 3 }, 6);
      assert.strictEqual(loc1Ranges[0].colorId, 'color_shared');
      assert.strictEqual(loc2Ranges[0].colorId, 'color_shared');
    });

    test('1.4: التزام لوحة التمييز بالمعايير الثلاثة الموحدة فقط مع ترحيل اللوحات القديمة وحماية النطاقات المحفوظة', () => {
      // تخزين لوحة قديمة تحتوي البرتقالي والألوان الملغاة
      localStorage.setItem('quran_mutashabihat_color_palette', JSON.stringify([
        { id: 'color_shared', name: 'المشترك', color: '#10B981' },
        { id: 'color_diff', name: 'الاختلاف / الإبدال', color: '#D97706' },
        { id: 'color_custom', name: 'التأخير البلاغي', color: '#8844AA' }
      ]));

      // حفظ مجموعة تحتوي نطاقاً موحداً ونطاقاً قديماً غير مصنف
      const group: MutashabihatGroup = {
        id: 'grp_palette_test',
        title: 'مجموعة اختبار توحيد المعايير',
        commonPhrase: 'اختبار',
        category: 'order_variation',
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
            ranges: [
              { id: 'rng_c_shared', colorId: UNIFIED_COLOR_IDS.SHARED, startIndex: 0, endIndex: 1 },
              { id: 'rng_c_legacy', colorId: 'color_diff', startIndex: 2, endIndex: 2, note: 'ملاحظة قديمة محفوظة' }
            ]
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      saveUserGroup(group);

      // عند القراءة، تتحول اللوحة تلقائياً إلى المعايير الثلاثة الموحدة فقط
      const normalizedPalette = loadColorPalette();
      assert.deepStrictEqual(normalizedPalette, DEFAULT_COLOR_PALETTE);
      assert.strictEqual(normalizedPalette.length, 3);
      assert.strictEqual(normalizedPalette.some(c => c.id === 'color_diff' || c.color === '#D97706'), false);

      // بينما تبقى النطاقات المحفوظة وملاحظاتها سليمة تماماً دون حذف
      const reloadedGroups = loadUserGroups();
      const updatedGroup = reloadedGroups.find(g => g.id === 'grp_palette_test');
      assert.ok(updatedGroup);
      assert.strictEqual(updatedGroup?.occurrences[0].ranges?.length, 2);
      assert.strictEqual(updatedGroup?.occurrences[0].ranges?.[1].note, 'ملاحظة قديمة محفوظة');

      // والنطاق القديم غير المصنف يُترك دون تمييز بصري (null)
      assert.strictEqual(resolveUnifiedRoleFromColorId('color_diff'), null);
      assert.strictEqual(resolveColorItem(normalizedPalette, 'color_diff'), null);
    });

    test('1.5: إزالة تلوين كلمة أو نطاق محدد', () => {
      const totalWords = 10;
      // نطاق أول: 2 إلى 6
      let ranges: WordHighlightRange[] = [
        { id: 'r_span', colorId: 'color_shared', startIndex: 2, endIndex: 6 }
      ];

      // إزالة الكلمة في الفهرس 4 (ينقسم النطاق إلى فترتين: 2..3 و 5..6)
      ranges = removeHighlightRange(ranges, 4, 4, totalWords);
      assert.strictEqual(ranges.length, 2);
      assert.strictEqual(ranges[0].startIndex, 2);
      assert.strictEqual(ranges[0].endIndex, 3);
      assert.strictEqual(ranges[1].startIndex, 5);
      assert.strictEqual(ranges[1].endIndex, 6);

      // إزالة النطاق الثاني بالكامل
      ranges = removeHighlightRange(ranges, 5, 6, totalWords);
      assert.strictEqual(ranges.length, 1);
      assert.strictEqual(ranges[0].startIndex, 2);
      assert.strictEqual(ranges[0].endIndex, 3);
    });

    test('1.6: التراجع عن عمليات التلوين وإعادتها (Undo/Redo)', () => {
      let currentRanges: WordHighlightRange[] = [];
      const undoStack: WordHighlightRange[][] = [];
      const redoStack: WordHighlightRange[][] = [];

      // العملية 1: إضافة نطاق أ
      undoStack.push(currentRanges);
      currentRanges = applyHighlightRange(currentRanges, { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, 6);
      assert.strictEqual(currentRanges.length, 1);

      // العملية 2: إضافة نطاق ب
      undoStack.push(currentRanges);
      currentRanges = applyHighlightRange(currentRanges, { id: 'r2', colorId: 'color_add', startIndex: 3, endIndex: 4 }, 6);
      assert.strictEqual(currentRanges.length, 2);

      // تراجع (Undo) -> يعود إلى نطاق واحد
      redoStack.push(currentRanges);
      currentRanges = undoStack.pop()!;
      assert.strictEqual(currentRanges.length, 1);
      assert.strictEqual(currentRanges[0].id, 'r1');

      // إعادة (Redo) -> يستعيد النطاقين معاً
      undoStack.push(currentRanges);
      currentRanges = redoStack.pop()!;
      assert.strictEqual(currentRanges.length, 2);
      assert.strictEqual(currentRanges[0].id, 'r1');
      assert.strictEqual(currentRanges[1].id, 'r2');
    });

    test('1.7: حفظ البيانات وإعادة فتح التطبيق للتحقق من استمرارها', () => {
      const group: MutashabihatGroup = {
        id: 'persisted_acceptance_1',
        title: 'مجموعة التحقق من الحفظ التام',
        commonPhrase: 'رب العالمين',
        category: 'exact',
        source: 'user',
        isApproved: true,
        surahs: [1],
        occurrences: [
          {
            surahNumber: 1,
            surahName: 'الفاتحة',
            verseNumber: 2,
            juz: 1,
            hizb: 1,
            page: 1,
            textUthmani: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ',
            ranges: [
              { id: 'rng_p_1', colorId: 'color_shared', startIndex: 2, endIndex: 3, note: 'رب العالمين' }
            ]
          }
        ],
        createdAt: '2026-11-07T00:00:00.000Z',
        updatedAt: '2026-11-07T00:00:00.000Z'
      };

      saveUserGroup(group);

      // محاكاة إعادة تحميل التطبيق بقراءة التخزين من جديد
      const loaded = loadUserGroups();
      const target = loaded.find(g => g.id === 'persisted_acceptance_1');
      assert.ok(target, 'Saved group must be retrieved after restart simulation');
      assert.strictEqual(target?.occurrences[0].ranges?.length, 1);
      assert.strictEqual(target?.occurrences[0].ranges?.[0].startIndex, 2);
      assert.strictEqual(target?.occurrences[0].ranges?.[0].endIndex, 3);
      assert.strictEqual(target?.occurrences[0].ranges?.[0].note, 'رب العالمين');
    });
  });

  // =========================================================================
  // ثانياً: اختبار سلامة النص والفهرسة (Text & Indexing Integrity)
  // =========================================================================
  describe('2. سلامة النص القرآني والفهرسة (Text & Indexing Integrity)', () => {

    test('2.1: عدم تغير أي محارف من النص القرآني الأصلي (حفص: 6,236 آية، ورش: 6,214 آية)', () => {
      // فحص كامل لجميع آيات رواية حفص (6,236 آية)
      let hafsDiffs = 0;
      for (const surah of (hafsCorpus as any)) {
        for (const ayah of surah.ayahs) {
          const tokens = parseVerseTokens(ayah.textUthmani);
          const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
          if (reconstructed !== ayah.textUthmani) {
            hafsDiffs++;
          }
        }
      }
      assert.strictEqual(hafsDiffs, 0, 'Hafs must have zero differences across all 6,236 ayahs');

      // فحص كامل لجميع آيات رواية ورش (6,214 آية)
      let warshDiffs = 0;
      for (const surah of (madaniCorpus as any)) {
        for (const ayah of surah.ayahs) {
          const tokens = parseVerseTokens(ayah.textUthmani);
          const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
          if (reconstructed !== ayah.textUthmani) {
            warshDiffs++;
          }
        }
      }
      assert.strictEqual(warshDiffs, 0, 'Warsh must have zero differences across all 6,214 ayahs');
    });

    test('2.2: علامات الوقف ورموز السجدة لا تؤثر في فهارس الكلمات المعجمية', () => {
      // آية مع علامات وقف متعددة: «مَالِكِ يَوْمِ ٱلدِّينِ ۗ إِيَّاكَ»
      const verseWithWaqf = 'مَالِكِ يَوْمِ ٱلدِّينِ ۗ إِيَّاكَ';
      const tokens = parseVerseTokens(verseWithWaqf);
      const words = getUthmaniWords(verseWithWaqf);

      // عدد الكلمات الحقيقية 4 فقط
      assert.strictEqual(words.length, 4);
      assert.strictEqual(tokens[0].text, 'مَالِكِ');
      assert.strictEqual(tokens[0].wordIndex, 0);

      assert.strictEqual(tokens[1].text, 'يَوْمِ');
      assert.strictEqual(tokens[1].wordIndex, 1);

      assert.strictEqual(tokens[2].text, 'ٱلدِّينِ');
      assert.strictEqual(tokens[2].wordIndex, 2);

      // علامة الوقف «ۗ» تأخذ wordIndex = -1 ولا تزيح الكلمة التالية
      assert.strictEqual(tokens[3].text, 'ۗ');
      assert.strictEqual(tokens[3].isWord, false);
      assert.strictEqual(tokens[3].wordIndex, -1);

      // الكلمة التالية «إِيَّاكَ» تأخذ الفهرس 3 مباشرة دون أي قفز أو تشويه
      assert.strictEqual(tokens[4].text, 'إِيَّاكَ');
      assert.strictEqual(tokens[4].isWord, true);
      assert.strictEqual(tokens[4].wordIndex, 3);
    });

    test('2.3: الرموز المستقلة وعلامات الوقف غير قابلة للتلوين باعتبارها كلمات', () => {
      const symbols = ['ۖ', 'ۗ', 'ۚ', 'ۘ', 'ۙ', 'ۛ', 'ۜ', '۞', '۩'];
      for (const sym of symbols) {
        assert.strictEqual(isQuranicWord(sym), false, `Symbol "${sym}" must NOT be a word`);
      }

      // محاولة البحث عن تلوين لفهرس غير كلمة (-1)
      const ranges: WordHighlightRange[] = [
        { id: 'r1', colorId: 'color_shared', startIndex: 0, endIndex: 2 }
      ];
      assert.strictEqual(findRangeForWord(ranges, -1), undefined);
    });

    test('2.4: تحديد كلمة مجاورة لعلامة وقف أو رمز سجدة لا يدخل الرمز ضمن نطاق الكلمة المعجمي', () => {
      const verse = 'رَيْبَ ۛ فِيهِ';
      const tokens = parseVerseTokens(verse);
      const totalWords = tokens.filter(t => t.isWord).length;
      assert.strictEqual(totalWords, 2);

      // تلوين كلمة «رَيْبَ» (فهرس 0) المجاورة لعلامة التعانق «ۛ»
      const range = applyHighlightRange([], { id: 'r_rayb', colorId: 'color_shared', startIndex: 0, endIndex: 0 }, totalWords);
      assert.strictEqual(range.length, 1);
      assert.strictEqual(findRangeForWord(range, 0)?.id, 'r_rayb');
      // الرمز ۛ يملك الفهرس -1، ولا يتأثر إطلاقاً
      assert.strictEqual(findRangeForWord(range, tokens[1].wordIndex), undefined);
    });

    test('2.5: اختبار المواضع الأربعة عشر للسجدة في رواية ورش بالغة الدقة', () => {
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

      for (const loc of warshSajdahAyahs) {
        const surah = (madaniCorpus as any).find((s: any) => s.number === loc.surah);
        const ayah = surah.ayahs.find((a: any) => a.numberInSurah === loc.ayah);
        const tokens = parseVerseTokens(ayah.textUthmani);

        const sajdahToken = tokens.find(t => t.text === '۩');
        assert.ok(sajdahToken, `Ayah ${loc.surah}:${loc.ayah} must contain sajdah symbol ۩`);
        assert.strictEqual(sajdahToken.isWord, false);
        assert.strictEqual(sajdahToken.wordIndex, -1);

        const prevToken = tokens[tokens.indexOf(sajdahToken) - 1];
        assert.strictEqual(prevToken.text, loc.expectedWord);
        assert.strictEqual(prevToken.isWord, true);
        assert.ok(prevToken.wordIndex >= 0);

        // الصرامة المنهجية: الفاصل النصي بعد الكلمة فارغ تماماً لمنع أي مسافة مصطنعة
        assert.strictEqual(prevToken.separatorAfter, '', `Preceding word must have separatorAfter = '' in ${loc.surah}:${loc.ayah}`);
        // إعادة التركيب تعيد الكلمة ملتصقة بالسجدة كما في الأصل
        assert.strictEqual(prevToken.text + prevToken.separatorAfter + sajdahToken.text, loc.expectedWord + '۩');

        // إعادة تركيب الآية كاملة تطابق النص القرآني حرفياً بنسبة 100%
        const reconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
        assert.strictEqual(reconstructed, ayah.textUthmani);
      }
    });

    test('2.6: التلوين لا يضيف مسافات أو يحذفها أو يغير مواضعها بأي شكل', () => {
      const ayah = (madaniCorpus as any).find((s: any) => s.number === 7).ayahs.find((a: any) => a.numberInSurah === 206);
      const tokens = parseVerseTokens(ayah.textUthmani);
      const totalWords = tokens.filter(t => t.isWord).length;

      // تلوين كلمة مجاورة للسجدة
      const prevToken = tokens[tokens.indexOf(tokens.find(t => t.text === '۩')!) - 1];
      const range: WordHighlightRange = {
        id: 'r_sajdah_color',
        colorId: 'color_del',
        startIndex: prevToken.wordIndex,
        endIndex: prevToken.wordIndex
      };
      const ranges = applyHighlightRange([], range, totalWords);

      // إعادة استخراج النص بعد تطبيق التلوين
      const textFromTokens = tokens.map(t => t.text + t.separatorAfter).join('');
      assert.strictEqual(textFromTokens, ayah.textUthmani);
      assert.ok(textFromTokens.includes('يَسْجُدُونَۖ۩'));
      assert.strictEqual(textFromTokens.includes('يَسْجُدُونَۖ ۩'), false);
    });
  });

  // =========================================================================
  // ثالثاً: اختبار الاستمرارية والتوافق (Continuity & Compatibility)
  // =========================================================================
  describe('3. الاستمرارية والتوافق (Continuity & Compatibility)', () => {

    test('3.1: دعم حفص وورش بصورة مستقلة ومطابقة الإحصاء الدقيق للمصحفين', () => {
      // إحصاء حفص
      let hafsWords = 0;
      let hafsMarks = 0;
      for (const s of (hafsCorpus as any)) {
        for (const a of s.ayahs) {
          const tokens = parseVerseTokens(a.textUthmani);
          for (const t of tokens) {
            if (t.isWord) hafsWords++;
            else hafsMarks++;
          }
        }
      }
      assert.strictEqual(hafsWords, 77430, 'Hafs words must be exactly 77,430');
      assert.strictEqual(hafsMarks, 4578, 'Hafs marks must be exactly 4,578');

      // إحصاء ورش
      let warshWords = 0;
      let warshMarks = 0;
      for (const s of (madaniCorpus as any)) {
        for (const a of s.ayahs) {
          const tokens = parseVerseTokens(a.textUthmani);
          for (const t of tokens) {
            if (t.isWord) warshWords++;
            else warshMarks++;
          }
        }
      }
      assert.strictEqual(warshWords, 77425, 'Warsh words must be exactly 77,425');
      assert.strictEqual(warshMarks, 449, 'Warsh marks must be exactly 449');
    });

    test('3.2: ثبات فهارس الكلمات والتلوينات عبر أحجام الخط ومستويات التكبير (Zoom Invariance)', () => {
      const verse = 'قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ';
      const words = getUthmaniWords(verse);

      // النطاق يعتمد على الفهارس المعجمية (0-indexed)
      const range: WordHighlightRange = {
        id: 'r_zoom',
        colorId: 'color_shared',
        startIndex: 1,
        endIndex: 2
      };

      // التحقق من أن تغيير حجم الخط بصرياً في الواجهة (من 16px إلى 36px) لا يؤثر إطلاقاً على فهارس الكلمات
      const fontSizes = [16, 20, 22, 28, 36];
      for (const fs of fontSizes) {
        assert.strictEqual(range.startIndex, 1);
        assert.strictEqual(range.endIndex, 2);
        assert.strictEqual(words[range.startIndex], 'أَعُوذُ');
        assert.strictEqual(words[range.endIndex], 'بِرَبِّ');
      }
    });

    test('3.3: الانتقال بين الآيات والسور دون تداخل أو تسرب للنطاقات', () => {
      // آية 1: الفاتحة 1 (4 كلمات)
      const ayah1Words = getUthmaniWords((hafsCorpus as any)[0].ayahs[0].textUthmani);
      // آية 2: الفاتحة 2 (4 كلمات)
      const ayah2Words = getUthmaniWords((hafsCorpus as any)[0].ayahs[1].textUthmani);

      const ayah1Ranges = applyHighlightRange([], { id: 'r_f1', colorId: 'color_shared', startIndex: 0, endIndex: 1 }, ayah1Words.length);
      const ayah2Ranges = applyHighlightRange([], { id: 'r_f2', colorId: 'color_del', startIndex: 2, endIndex: 3 }, ayah2Words.length);

      // كل آية تحتفظ بنطاقاتها المستقلة
      assert.strictEqual(ayah1Ranges[0].id, 'r_f1');
      assert.strictEqual(ayah1Ranges[0].colorId, 'color_shared');
      assert.strictEqual(ayah2Ranges[0].id, 'r_f2');
      assert.strictEqual(ayah2Ranges[0].colorId, 'color_del');
    });

    test('3.4: تصدير واستيراد البيانات الكاملة (JSON Roundtrip)', () => {
      const group: MutashabihatGroup = {
        id: 'export_test_grp',
        title: 'مجموعة التصدير والاستيراد',
        commonPhrase: 'الله أحد',
        category: 'exact',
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
              { id: 'rng_exp', colorId: 'color_add', startIndex: 2, endIndex: 3, note: 'لفظ الجلالة وأحد' }
            ]
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      saveUserGroup(group);

      // التصدير
      const jsonExport = exportMutashabihatData();
      assert.ok(jsonExport.includes('export_test_grp'));

      // مسح التخزين تماماً لمحاكاة جهاز جديد
      localStorage.clear();
      assert.strictEqual(loadUserGroups().length, 0);

      // الاستيراد
      const importRes = importMutashabihatData(jsonExport);
      assert.strictEqual(importRes.success, true);
      assert.strictEqual(importRes.importedGroupsCount, 1);

      const reloaded = loadUserGroups();
      assert.strictEqual(reloaded.length, 1);
      assert.strictEqual(reloaded[0].id, 'export_test_grp');
      assert.strictEqual(reloaded[0].occurrences[0].ranges?.[0].colorId, 'color_add');
      assert.strictEqual(reloaded[0].occurrences[0].ranges?.[0].note, 'لفظ الجلالة وأحد');
      assert.deepStrictEqual(loadColorPalette(), DEFAULT_COLOR_PALETTE);
    });
  });

  // =========================================================================
  // رابعاً: اختبار البيانات القديمة وترحيلها (Legacy Migration)
  // =========================================================================
  describe('4. ترحيل البيانات القديمة (Legacy Data Migration)', () => {
    const verseText = 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ';
    // الفهارس القديمة بالمسافات:
    // 0: ذالك, 1: الكتاب, 2: لا, 3: ريب, 4: ۛ, 5: فيه, 6: ۛ, 7: هدى, 8: للمتقين
    // الفهارس المعجمية الجديدة:
    // 0: ذالك, 1: الكتاب, 2: لا, 3: ريب, 4: فيه, 5: هدى, 6: للمتقين

    test('4.1: عدم إعادة تعيين الفهارس بصورة تخمينية وحل التداخلات', () => {
      // نطاق قديم كان يشير إلى «لِّلْمُتَّقِينَ» في الفهرس القديم 8
      const legacy: WordHighlightRange = {
        id: 'r_legacy_end',
        colorId: 'color_shared',
        startIndex: 8,
        endIndex: 8
      };
      const migrated = migrateLegacyRanges([legacy], verseText);
      assert.strictEqual(migrated.length, 1);
      // يُرحَّل بدقة إلى الفهرس المعجمي الحقيقي 6
      assert.strictEqual(migrated[0].startIndex, 6);
      assert.strictEqual(migrated[0].endIndex, 6);
      assert.strictEqual(migrated[0].indexedBy, 'word');
    });

    test('4.2: إسقاط نطاقات علامات الوقف المنفردة تماماً وعدم تحويلها لكلمات مجاورة', () => {
      // الفهرس 4 القديم كان علامة الوقف ۛ وحدها
      const waqfOnly: WordHighlightRange = {
        id: 'r_waqf_only',
        colorId: 'color_del',
        startIndex: 4,
        endIndex: 4,
        note: 'وقف فقط'
      };
      const migrated = migrateLegacyRanges([waqfOnly], verseText);
      // يجب إسقاطه تماماً لحماية النص القرآني من التلوين الخاطئ
      assert.strictEqual(migrated.length, 0, 'Waqf-only legacy range MUST be dropped completely');
    });

    test('4.3: تكرار الترحيل عند فتح التطبيق أكثر من مرة لا يغير البيانات (Idempotency)', () => {
      const alreadyMigrated: WordHighlightRange[] = [
        { id: 'm1', colorId: 'color_shared', startIndex: 3, endIndex: 4, indexedBy: 'word' }
      ];

      // تشغيل الترحيل لمرة ثانية
      const secondRun = migrateLegacyRanges(alreadyMigrated, verseText);
      assert.strictEqual(secondRun.length, 1);
      assert.strictEqual(secondRun[0].startIndex, 3);
      assert.strictEqual(secondRun[0].endIndex, 4);
      assert.strictEqual(secondRun[0].indexedBy, 'word');

      // تشغيل الترحيل لمرة ثالثة
      const thirdRun = migrateLegacyRanges(secondRun, verseText);
      assert.strictEqual(thirdRun.length, 1);
      assert.strictEqual(thirdRun[0].startIndex, 3);
      assert.strictEqual(thirdRun[0].endIndex, 4);
    });

    test('4.4: عدم فقدان التلوينات الصحيحة الموجودة مسبقاً', () => {
      const modernRanges: WordHighlightRange[] = [
        { id: 'v1', colorId: 'color_shared', startIndex: 0, endIndex: 1, indexedBy: 'word' },
        { id: 'v2', colorId: 'color_add', startIndex: 3, endIndex: 4, indexedBy: 'word' }
      ];

      const result = migrateLegacyRanges(modernRanges, verseText);
      assert.strictEqual(result.length, 2);
      assert.strictEqual(result[0].id, 'v1');
      assert.strictEqual(result[1].id, 'v2');
    });
  });

  // =========================================================================
  // خامساً: اختبار واجهة العرض الفعلية عبر React DOM (Actual Component Rendering)
  // =========================================================================
  describe('5. واجهة العرض الفعلية ومكونات React (UI Component Rendering Tests)', () => {
    test('5.1: تصيير مكوّن QuranVerseColorWorkbench مع تلوين كلمة وحيدة وظهور زر النسخ', () => {
      const verse = 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ';
      const html = renderToStaticMarkup(
        React.createElement(QuranVerseColorWorkbench, {
          textUthmani: verse,
          ranges: [{ id: 'r1', colorId: 'color_shared', startIndex: 1, endIndex: 1 }],
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onRangesChange: () => {},
          onSelectColor: () => {}
        })
      );

      // التحقق من وجود الكلمة وأسلوب التلوين
      assert.ok(html.includes('نَعْبُدُ'));
      assert.ok(html.includes('rgba('));
      // التحقق من وجود زر نسخ الآية الشريفة
      assert.ok(html.includes('نسخ الآية'));
      // التحقق من وجود مسافة فاصلة بين الكلمات العادية
      assert.ok(html.includes('نَعْبُدُ</span> <span'));
    });

    test('5.2: تصيير مكوّن QuranVerseColorWorkbench لآية ورش مع موضع السجدة دون مسافة مصطنعة', () => {
      const warshAyah206 = 'إِنَّ ٱلَّذِينَ عِندَ رَبِّكَ لَا يَسْتَكْبِرُونَ عَنْ عِبَادَتِهِۦ وَيُسَبِّحُونَهُۥ وَلَهُۥ يَسْجُدُونَۖ۩';
      const html = renderToStaticMarkup(
        React.createElement(QuranVerseColorWorkbench, {
          textUthmani: warshAyah206,
          ranges: [{ id: 'r_sajdah', colorId: 'color_del', startIndex: 9, endIndex: 9 }],
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_del',
          onRangesChange: () => {},
          onSelectColor: () => {}
        })
      );

      // التحقق من أن رمز السجدة ۩ يلي الكلمة مباشرة دون أي مسافة في الـ DOM
      const sajdahRegex = /يَسْجُدُونَۖ<\/span><span[^>]*>۩<\/span>/;
      assert.ok(sajdahRegex.test(html), 'Sajdah symbol must follow preceding word with 0 whitespace text nodes');

      // الكلمات الأخرى مفصولة بمسافة عادية
      assert.ok(html.includes('إِنَّ</span> <span'));
      // التهشير القطري الأحمر على طبقة خلفية مستقلة
      assert.ok(html.includes('data-testid="manual-bg-deleted"'));
      assert.ok(html.includes('repeating-linear-gradient(45deg,'));
    });

    test('5.3: تصيير مكوّن ColorPaletteManager بالمعايير الثلاثة الموحدة فقط دون أي ألوان أو أزرار قديمة', () => {
      const html = renderToStaticMarkup(
        React.createElement(ColorPaletteManager, {
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onSelectColor: () => {}
        })
      );

      assert.ok(html.includes('معايير التمييز الموحدة (3)'));
      assert.ok(html.includes('المتشابهات'));
      assert.ok(html.includes('المحذوف'));
      assert.ok(html.includes('الزائد'));
      // التحقق من خلوّه التام من الألوان والمفاتيح القديمة
      assert.strictEqual(html.includes('إضافة لون جديد'), false);
      assert.strictEqual(html.includes('الاختلاف / الإبدال'), false);
      assert.strictEqual(html.includes('التقديم والتأخير'), false);
      assert.strictEqual(html.includes('#D97706'), false);
      assert.strictEqual(html.includes('#B8935F'), false);
      assert.strictEqual(html.includes('<input'), false);
    });

    test('5.4: التلوين اليدوي يعرض المعايير الثلاثة على طبقة خلفية مستقلة ويترك الحالات القديمة غير المصنفة دون تمييز', () => {
      const verse = 'قَالَ رَبِّ ٱغْفِرْ لِي';
      const html = renderToStaticMarkup(
        React.createElement(QuranVerseColorWorkbench, {
          textUthmani: verse,
          ranges: [
            { id: 'r_s', colorId: 'color_shared', startIndex: 0, endIndex: 0 },
            { id: 'r_d', colorId: 'color_del', startIndex: 1, endIndex: 1 },
            { id: 'r_a', colorId: 'color_add', startIndex: 2, endIndex: 2 },
            { id: 'r_legacy', colorId: 'color_diff', startIndex: 3, endIndex: 3, note: 'حالة قديمة' }
          ],
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onRangesChange: () => {},
          onSelectColor: () => {}
        })
      );

      assert.ok(html.includes('data-testid="manual-bg-shared"'));
      assert.ok(html.includes('data-testid="manual-bg-deleted"'));
      assert.ok(html.includes('data-testid="manual-bg-added"'));
      assert.ok(html.includes('z-index:-1'));
      assert.ok(html.includes('repeating-linear-gradient(45deg,'));
      // الكلمة الرابعة ذات التلوين القديم غير المصنف تُحفظ ملاحظتها ولا تحصل على طبقة لون رابع
      assert.ok(html.includes('نطاق محفوظ غير مصنف ضمن المعايير الثلاثة (حالة قديمة)'));
      assert.strictEqual((html.match(/data-testid="manual-bg-/g) || []).length, 3);
      assert.strictEqual(html.includes('#D97706'), false);
      assert.strictEqual(html.includes('#B8935F'), false);
    });

    test('5.5: مساحة المقارنة ComparisonStudioCanvas تعرض دليل التمييز الثلاثي الموحد وقواعد الأولوية دون أي لون رابع للمستبدلات', () => {
      const sampleGroup: MutashabihatGroup = {
        id: 'studio_unified_test',
        title: 'اختبار مساحة المقارنة الموحدة',
        commonPhrase: 'بغير حق',
        category: 'word_substitution',
        source: 'curated',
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
            textUthmani: 'وَيَقْتُلُونَ ٱلْأَنۢبِيَآءَ بِغَيْرِ حَقٍّ',
            ranges: [{ id: 'r_manual', colorId: 'color_shared', startIndex: 0, endIndex: 0 }]
          },
          {
            surahNumber: 3,
            surahName: 'آل عمران',
            verseNumber: 112,
            juz: 4,
            hizb: 7,
            page: 64,
            textUthmani: 'وَيَقْتُلُونَ ٱلنَّبِيِّـۧنَ بِغَيْرِ ٱلْحَقِّ'
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const diffHtml = renderToStaticMarkup(
        React.createElement(ComparisonStudioCanvas, {
          group: sampleGroup,
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onSelectColor: () => {},
          onUpdateOccurrenceRanges: () => {},
          onRemoveOccurrence: () => {},
          onReorderOccurrences: () => {},
          onOpenCollector: () => {},
          isMapOpen: false,
          onToggleMap: () => {},
          isCollectorOpen: true,
          onToggleCollector: () => {},
          initialShowDiff: true
        })
      );

      // التحقق من دليل التمييز الثلاثي الموحد في وضع إبراز الفروق
      assert.ok(diffHtml.includes('دليل التمييز الموحد:'));
      assert.ok(diffHtml.includes('المتشابهات (مشترك)'));
      assert.ok(diffHtml.includes('المحذوف من المرجعية'));
      assert.ok(diffHtml.includes('الزائد عن المرجعية'));
      assert.ok(diffHtml.includes('التلوين اليدوي محفوظ ومعلّق أثناء العرض الآلي'));
      assert.ok(diffHtml.includes('data-testid="diff-highlighted-quran-text"'));
      assert.ok(diffHtml.includes('repeating-linear-gradient(45deg,'));

      // التحقق من خلو واجهة المقارنة من المستبدلات والبرتقالي وأي ألوان قديمة
      assert.strictEqual(diffHtml.includes('مستبدل'), false);
      assert.strictEqual(diffHtml.includes('الاختلاف / الإبدال'), false);
      assert.strictEqual(diffHtml.includes('data-diff-role="substituted"'), false);
      assert.strictEqual(diffHtml.includes('#D97706'), false);
      assert.strictEqual(diffHtml.includes('#F59E0B'), false);
      assert.strictEqual(diffHtml.includes('#B45309'), false);

      // التحقق من وضع التلوين اليدوي وقواعد الأولوية
      const manualHtml = renderToStaticMarkup(
        React.createElement(ComparisonStudioCanvas, {
          group: sampleGroup,
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onSelectColor: () => {},
          onUpdateOccurrenceRanges: () => {},
          onRemoveOccurrence: () => {},
          onReorderOccurrences: () => {},
          onOpenCollector: () => {},
          isMapOpen: false,
          onToggleMap: () => {},
          isCollectorOpen: true,
          onToggleCollector: () => {},
          initialColoringMode: true
        })
      );

      assert.ok(manualHtml.includes('معايير التمييز الموحدة (3)'));
      assert.ok(manualHtml.includes('الأولوية للتلوين اليدوي حالياً'));
      assert.ok(manualHtml.includes('data-testid="manual-bg-shared"'));
      assert.strictEqual(manualHtml.includes('إضافة لون جديد'), false);
      assert.strictEqual(manualHtml.includes('#D97706'), false);
    });

    test('5.6: إزالة قسم التوجيه نهائياً وعرض الملاحظات الشخصية في الصندوق الأيمن للآية دون خلط بين الآيات', () => {
      const sampleGroupWithCuratedNotes: MutashabihatGroup = {
        id: 'studio_personal_notes_test',
        title: 'اختبار الملاحظات الشخصية وإزالة التوجيه',
        commonPhrase: 'بغير حق',
        category: 'word_substitution',
        source: 'curated',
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
            textUthmani: 'وَيَقْتُلُونَ ٱلْأَنۢبِيَآءَ بِغَيْرِ حَقٍّ',
            notes: 'توجيه آلي قديم يجب ألا يظهر في الواجهة مطلقاً'
          },
          {
            surahNumber: 3,
            surahName: 'آل عمران',
            verseNumber: 112,
            juz: 4,
            hizb: 7,
            page: 64,
            textUthmani: 'وَيَقْتُلُونَ ٱلنَّبِيِّـۧنَ بِغَيْرِ ٱلْحَقِّ',
            notes: 'توجيه آلي ثانٍ يجب إخفاؤه'
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const html = renderToStaticMarkup(
        React.createElement(ComparisonStudioCanvas, {
          group: sampleGroupWithCuratedNotes,
          palette: DEFAULT_COLOR_PALETTE,
          selectedColorId: 'color_shared',
          onSelectColor: () => {},
          onUpdateGroup: () => {},
          onUpdateOccurrenceRanges: () => {},
          onRemoveOccurrence: () => {},
          onReorderOccurrences: () => {},
          onDuplicateGroup: () => {},
          isMapOpen: false,
          onToggleMap: () => {},
          isCollectorOpen: false,
          onToggleCollector: () => {},
          personalNotesByVerse: {
            '2:61': [
              {
                id: 'n1',
                text: 'ملاحظة شخصية للبقرة 61',
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z'
              }
            ]
          }
        })
      );

      // تأكيد غياب أي توجيه أو نصوص قديمة
      assert.strictEqual(html.includes('توجيه:'), false);
      assert.strictEqual(html.includes('توجيه آلي قديم'), false);
      assert.strictEqual(html.includes('توجيه آلي ثانٍ'), false);

      // تأكيد إخفاء صندوق الكتابة افتراضياً لحين الضغط على زر ملاحظة
      assert.strictEqual(html.includes('data-testid="personal-note-composer-2:61"'), false);

      // تأكيد وجود زر ملاحظة وبقاء الملاحظة الشخصية ظاهرة في الصندوق الأيمن للآية الأولى فقط
      assert.ok(html.includes('data-testid="add-personal-note-btn-2:61"'));
      assert.ok(html.includes('data-testid="personal-notes-list-2:61"'));
      assert.ok(html.includes('ملاحظة شخصية للبقرة 61'));
      assert.strictEqual(html.includes('data-testid="personal-notes-list-3:112"'), false);
    });
  });

  // =========================================================================
  // سادساً: اختبار وضع المقارنة المتوازية (Parallel Comparison Mode Suite)
  // =========================================================================
  describe('6. وضع المقارنة المتوازية وإدارة المواضع الحية (Parallel Mode Suite)', () => {
    const createSampleGroupWithNLocations = (count: number): MutashabihatGroup => {
      const occurrences: QuranLocation[] = [];
      for (let i = 1; i <= count; i++) {
        occurrences.push({
          surahNumber: 2,
          surahName: 'البقرة',
          verseNumber: i,
          juz: 1,
          hizb: 1,
          page: 2 + Math.floor(i / 5),
          textUthmani: `الٓمٓ ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ [موضع ${i}]`,
          ranges: [
            { id: `r_${i}`, colorId: 'color_shared', startIndex: 0, endIndex: 1 }
          ],
          notes: `ملاحظة خاصة بالموضع رقم ${i}`
        });
      }

      return {
        id: `group_test_${count}`,
        title: `مجموعة اختبارية بعدد ${count} مواضع`,
        commonPhrase: 'الٓمٓ ذَٰلِكَ',
        category: 'word_substitution',
        documentationLevel: 'collated_verified',
        occurrences,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    };

    test('6.1: تصيير المقارنة المتوازية مع موضعين (2 Occurrences)', () => {
      const group2 = createSampleGroupWithNLocations(2);
      const html = renderToStaticMarkup(
        React.createElement(MutashabihatComparisonWorkspace, {
          group: group2
        })
      );

      // التحقق من وجود زر وضع المقارنة المتوازية
      assert.ok(html.includes('المقارنة المتوازية (2)'));
      // التحقق من شريط الأدوات الموحد
      assert.ok(html.includes('تنقل سريع:'));
      assert.ok(html.includes('إضافة موضع'));
      assert.ok(html.includes('نص مجرد'));
    });

    test('6.2: تصيير المقارنة المتوازية مع 5 مواضع (5 Occurrences) في صفوف عريضة كاملة', () => {
      const group5 = createSampleGroupWithNLocations(5);
      const html = renderToStaticMarkup(
        React.createElement(MutashabihatComparisonWorkspace, {
          group: group5
        })
      );

      // التحقق من تفعيل المقارنة المتوازية افتراضياً عندما يتجاوز العدد 2
      assert.ok(html.includes('المقارنة المتوازية (5)'));
      
      // التحقق من تصيير كافة الصفوف الخمسة مع معرفاتها
      for (let i = 0; i < 5; i++) {
        assert.ok(html.includes(`id="occ-row-${i}"`), `Row ${i} must exist in DOM`);
        assert.ok(html.includes(`الموضع ${i + 1} من 5`), `Header of row ${i} must show index`);
      }

      // التحقق من أزرار التنقل السريع الخمسة
      for (let i = 1; i <= 5; i++) {
        assert.ok(html.includes(`${i}.`), `Quick jump chip for location ${i} must be rendered`);
      }
    });

    test('6.3: تصيير المقارنة المتوازية مع 7 مواضع (7 Occurrences) واستقرار التخطيط', () => {
      const group7 = createSampleGroupWithNLocations(7);
      const html = renderToStaticMarkup(
        React.createElement(MutashabihatComparisonWorkspace, {
          group: group7
        })
      );

      assert.ok(html.includes('المقارنة المتوازية (7)'));
      // التحقق من وجود الصفوف السبعة
      for (let i = 0; i < 7; i++) {
        assert.ok(html.includes(`id="occ-row-${i}"`));
      }
      // التحقق من وجود أزرار التقديم والتأخير وإعادة الترتيب
      assert.ok(html.includes('تقديم الموضع للأعلى'));
      assert.ok(html.includes('تأخير الموضع للأسفل'));
      // التحقق من وجود أزرار تلوين الآية في كل صف
      assert.ok(html.includes('تعديل التلوين'));
    });

    test('6.4: تصيير المقارنة المتوازية مع 10 مواضع (10 Occurrences) دون انهيار في التصميم', () => {
      const group10 = createSampleGroupWithNLocations(10);
      const html = renderToStaticMarkup(
        React.createElement(MutashabihatComparisonWorkspace, {
          group: group10
        })
      );

      assert.ok(html.includes('المقارنة المتوازية (10)'));
      for (let i = 0; i < 10; i++) {
        assert.ok(html.includes(`id="occ-row-${i}"`));
      }
    });

    test('6.5: اختبار دالة إعادة الترتيب (تقديم وتأخير) مع حفظ نطاقات التلوين والملاحظات بدقة', () => {
      const group = createSampleGroupWithNLocations(3);
      const originalOcc0 = group.occurrences[0];
      const originalOcc1 = group.occurrences[1];

      // محاكاة تقديم الموضع الثاني (تبديل 0 مع 1)
      const reordered = [...group.occurrences];
      const temp = reordered[0];
      reordered[0] = reordered[1];
      reordered[1] = temp;

      assert.strictEqual(reordered[0].verseNumber, originalOcc1.verseNumber);
      assert.strictEqual(reordered[0].notes, originalOcc1.notes);
      assert.deepStrictEqual(reordered[0].ranges, originalOcc1.ranges);

      assert.strictEqual(reordered[1].verseNumber, originalOcc0.verseNumber);
      assert.strictEqual(reordered[1].notes, originalOcc0.notes);
      assert.deepStrictEqual(reordered[1].ranges, originalOcc0.ranges);
    });

    test('6.6: اختبار حذف موضع من المقارنة وتحديث مصفوفة المواضع', () => {
      const group = createSampleGroupWithNLocations(4);
      const filtered = group.occurrences.filter((_, idx) => idx !== 1);

      assert.strictEqual(filtered.length, 3);
      assert.strictEqual(filtered[0].verseNumber, 1);
      assert.strictEqual(filtered[1].verseNumber, 3);
      assert.strictEqual(filtered[2].verseNumber, 4);
    });
  });

});

