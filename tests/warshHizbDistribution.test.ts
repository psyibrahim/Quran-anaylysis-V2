import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import hafsCorpus from '../src/data/quranCorpus.json';
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json';
import { QURAN_60_AHZAB, getHizbForVerse, getHizbMetadata } from '../src/data/quranHizbBoundaries';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import { computeHizbFrequencyProfile } from '../src/utils/hizbFrequencyCalculator';
import { QuranSurahCorpus } from '../src/types';

describe('Warsh Hizb Word Distribution — Verification Suite (H-03)', () => {

  // 1. فحص الآيات الـ 27 المتأثرة التي أثبتها التدقيق
  describe('1. فحص الآيات الـ 27 الحدية في مصحف ورش', () => {
    const affected27Verses = [
      { surah: 2, verse: 74, hafs: 75, expectedHizb: 2, oldWrongHizb: 1, desc: 'البقرة: أَفَتَطْمَعُونَ أَن يُّومِنُواْ لَكُمْ' },
      { surah: 2, verse: 141, hafs: 142, expectedHizb: 3, oldWrongHizb: 2, desc: 'البقرة: سَيَقُولُ السُّفَهَاءُ' },
      { surah: 2, verse: 201, hafs: 203, expectedHizb: 4, oldWrongHizb: 3, desc: 'البقرة: وَاذْكُرُواْ اُ۬للَّهَ فِےٓ أَيَّامٖ مَّعْدُودَٰتٖ' },
      { surah: 2, verse: 202, hafs: 204, expectedHizb: 4, oldWrongHizb: 3, desc: 'البقرة: وَمِنَ النَّاسِ مَن يُعْجِبُكَ قَوْلُهُ' },
      { surah: 2, verse: 251, hafs: 253, expectedHizb: 5, oldWrongHizb: 4, desc: 'البقرة: تِلْكَ الرُّسُلُ فَضَّلْنَا بَعْضَهُمْ' },
      { surah: 2, verse: 252, hafs: 254, expectedHizb: 5, oldWrongHizb: 4, desc: 'البقرة: يَا أَيُّهَا الَّذِينَ آمَنُوا أَنفِقُوا' },
      { surah: 4, verse: 87, hafs: 88, expectedHizb: 10, oldWrongHizb: 9, desc: 'النساء: فَمَا لَكُمْ فِي الْمُنَافِقِينَ فِئَتَيْنِ' },
      { surah: 4, verse: 147, hafs: 148, expectedHizb: 11, oldWrongHizb: 10, desc: 'النساء: لَّا يُحِبُّ اللَّهُ الْجَهْرَ بِالسُّوءِ' },
      { surah: 5, verse: 27, hafs: 25, expectedHizb: 11, oldWrongHizb: 12, desc: 'المائدة: قَالَ رَبِّ إِنِّي لَا أَمْلِكُ إِلَّا نَفْسِي' },
      { surah: 5, verse: 28, hafs: 26, expectedHizb: 11, oldWrongHizb: 12, desc: 'المائدة: قَالَ فَإِنَّهَا مُحَرَّمَةٌ عَلَيْهِمْ' },
      { surah: 5, verse: 82, hafs: 80, expectedHizb: 12, oldWrongHizb: 13, desc: 'المائدة: تَرَىٰ كَثِيرًا مِّنْهُمْ يَتَوَلَّوْنَ' },
      { surah: 5, verse: 83, hafs: 81, expectedHizb: 12, oldWrongHizb: 13, desc: 'المائدة: وَلَوْ كَانُوا يُؤْمِنُونَ بِاللَّهِ' },
      { surah: 6, verse: 36, hafs: 35, expectedHizb: 13, oldWrongHizb: 14, desc: 'الأنعام: وَإِن كَانَ كَبُرَ عَلَيْكَ إِعْرَاضُهُمْ' },
      { surah: 6, verse: 111, hafs: 110, expectedHizb: 14, oldWrongHizb: 15, desc: 'الأنعام: وَنُقَلِّبُ أَفْئِدَتَهُمْ وَأَبْصَارَهُمْ' },
      { surah: 7, verse: 87, hafs: 88, expectedHizb: 17, oldWrongHizb: 16, desc: 'الأعراف: قَالَ الْمَلَأُ الَّذِينَ اسْتَكْبَرُوا' },
      { surah: 9, verse: 93, hafs: 92, expectedHizb: 20, oldWrongHizb: 21, desc: 'التوبة: وَلَا عَلَى الَّذِينَ إِذَا مَا أَتَوْكَ' },
      { surah: 11, verse: 83, hafs: 84, expectedHizb: 24, oldWrongHizb: 23, desc: 'هود: وَإِلَىٰ مَدْيَنَ أَخَاهُمْ شُعَيْبًا' },
      { surah: 13, verse: 19, hafs: 17, expectedHizb: 25, oldWrongHizb: 26, desc: 'الرعد: أَنزَلَ مِنَ السَّمَاءِ مَاءً' },
      { surah: 13, verse: 20, hafs: 18, expectedHizb: 25, oldWrongHizb: 26, desc: 'الرعد: لِلَّذِينَ اسْتَجَابُوا لِرَبِّهِمُ الْحُسْنَىٰ' },
      { surah: 18, verse: 74, hafs: 75, expectedHizb: 31, oldWrongHizb: 30, desc: 'الكهف: قَالَ أَلَمْ أَقُل لَّكَ' },
      { surah: 27, verse: 56, hafs: 54, expectedHizb: 38, oldWrongHizb: 39, desc: 'النمل: وَلُوطًا إِذْ قَالَ لِقَوْمِهِ' },
      { surah: 27, verse: 57, hafs: 55, expectedHizb: 38, oldWrongHizb: 39, desc: 'النمل: أَئِنَّكُمْ لَتَأْتُونَ الرِّجَالَ' },
      { surah: 31, verse: 21, hafs: 22, expectedHizb: 42, oldWrongHizb: 41, desc: 'لقمان: وَمَن يُسْلِمْ وَجْهَهُ إِلَى اللَّهِ' },
      { surah: 36, verse: 27, hafs: 28, expectedHizb: 45, oldWrongHizb: 44, desc: 'يس: وَمَا أَنزَلْنَا عَلَىٰ قَوْمِهِ مِن بَعْدِهِ' },
      { surah: 39, verse: 31, hafs: 32, expectedHizb: 47, oldWrongHizb: 46, desc: 'الزمر: فَمَنْ أَظْلَمُ مِمَّن كَذَبَ عَلَى اللَّهِ' },
      { surah: 41, verse: 46, hafs: 47, expectedHizb: 49, oldWrongHizb: 48, desc: 'فصلت: إِلَيْهِ يُرَدُّ عِلْمُ السَّاعَةِ' },
      { surah: 43, verse: 23, hafs: 24, expectedHizb: 50, oldWrongHizb: 49, desc: 'الزخرف: قَالَ أَوَلَوْ جِئْتُكُم بِأَهْدَىٰ' }
    ];

    test('يجب أن تُسند جميع الآيات الـ 27 إلى أحزابها الشرعية الصحيحة في ورش', () => {
      for (const item of affected27Verses) {
        const surah = (madaniCorpus as unknown as QuranSurahCorpus[]).find(s => s.number === item.surah);
        assert.ok(surah, `Surah ${item.surah} not found`);
        const ayah = surah?.ayahs.find(a => a.numberInSurah === item.verse);
        assert.ok(ayah, `Ayah ${item.surah}:${item.verse} not found`);
        assert.ok(ayah?.numberInHafs?.includes(item.hafs), `numberInHafs does not include ${item.hafs}`);

        // الحساب القديم المغفل لـ numberInHafs
        const oldHizb = getHizbForVerse(item.surah, item.verse);
        assert.equal(oldHizb, item.oldWrongHizb, `Old calculation should fail on ${item.desc}`);

        // الحساب المصحح الممرر فيه numberInHafs
        const correctedHizb = getHizbForVerse(item.surah, item.verse, ayah?.numberInHafs);
        assert.equal(correctedHizb, item.expectedHizb, `Corrected calculation must yield ${item.expectedHizb} for ${item.desc}`);
      }
    });
  });

  // 2. فحص تعدد مقابلات numberInHafs (الآيات الـ 78 متعددة المقابل)
  describe('2. التحقق الدقيق من تعدد مقابلات numberInHafs للآيات الـ 78 في ورش', () => {
    test('يجب أن تقع جميع أرقام حفص في مصفوفة numberInHafs للآيات المتعددة داخل الحزب نفسه حصراً', () => {
      let multiCount = 0;
      for (const surah of (madaniCorpus as unknown as QuranSurahCorpus[])) {
        for (const ayah of surah.ayahs) {
          if (ayah.numberInHafs && ayah.numberInHafs.length > 1) {
            multiCount++;
            // حساب الحزب لكل رقم من أرقام حفص المقابلة
            const ahzabSet = new Set(
              ayah.numberInHafs.map((hNum: number) => getHizbForVerse(surah.number, hNum))
            );

            // الشرط الصارم: يجب أن تتطابق جميع الأرقام المقابلة على الحزب ذاته (حجم المجموعة = 1)
            assert.equal(
              ahzabSet.size,
              1,
              `Ayah ${surah.number}:${ayah.numberInSurah} maps to multiple Hafs verses [${ayah.numberInHafs.join(',')}] spanning multiple ahzab: [${Array.from(ahzabSet).join(',')}]`
            );

            // التحقق من أن getHizbForVerse مع تمرير المصفوفة يعيد نفس الحزب المتفق عليه
            const expectedHizb = Array.from(ahzabSet)[0];
            const actualHizb = getHizbForVerse(surah.number, ayah.numberInSurah, ayah.numberInHafs);
            assert.equal(actualHizb, expectedHizb, `Mismatch in multi-mapped ayah ${surah.number}:${ayah.numberInSurah}`);
          }
        }
      }
      // التأكد من فحص الآيات الـ 78 كاملة
      assert.equal(multiCount, 78, `Expected exactly 78 multi-mapping ayahs in Warsh, got ${multiCount}`);
    });
  });

  // 3. فحص حدود الأحزاب الستين كاملة في مصحف ورش
  describe('3. فحص حدود الأحزاب الستين كاملة في مصحف ورش', () => {
    test('يجب أن تتطابق آية بداية كل حزب من الأحزاب الـ 60 بدقة مع التعريف الكانوني عند استخدام numberInHafs', () => {
      for (const hz of QURAN_60_AHZAB) {
        const surah = (madaniCorpus as unknown as QuranSurahCorpus[]).find(s => s.number === hz.surahNumber);
        assert.ok(surah, `Surah ${hz.surahNumber} not found`);

        // إيجاد آية ورش المقابلة لآية بداية الحزب في حفص
        const startAyahInWarsh = surah?.ayahs.find(a => a.numberInHafs && a.numberInHafs.includes(hz.startAyah));
        assert.ok(startAyahInWarsh, `Start ayah for Hizb ${hz.hizb} not found in Warsh`);

        const hizbCalculated = getHizbForVerse(hz.surahNumber, startAyahInWarsh!.numberInSurah, startAyahInWarsh!.numberInHafs);
        assert.equal(hizbCalculated, hz.hizb, `Hizb ${hz.hizb} start verse calculated incorrectly`);

        // التأكد من أن الآية السابقة مباشرة تتبع الحزب السابق
        if (startAyahInWarsh!.numberInSurah > 1) {
          const prevAyah = surah?.ayahs.find(a => a.numberInSurah === startAyahInWarsh!.numberInSurah - 1);
          if (prevAyah) {
            const prevHizb = getHizbForVerse(hz.surahNumber, prevAyah.numberInSurah, prevAyah.numberInHafs);
            assert.equal(prevHizb, hz.hizb - 1, `Previous verse before Hizb ${hz.hizb} does not belong to ${hz.hizb - 1}`);
          }
        }
      }
    });

    test('يجب ألا تقع أي آية في أكثر من حزب أو تُفقد من أحزاب ورش الـ 6,214', () => {
      let totalVersesCounted = 0;
      const seenAyahs = new Set<string>();

      for (const surah of (madaniCorpus as unknown as QuranSurahCorpus[])) {
        for (const ayah of surah.ayahs) {
          totalVersesCounted++;
          const hizb = getHizbForVerse(surah.number, ayah.numberInSurah, ayah.numberInHafs);
          assert.ok(hizb >= 1 && hizb <= 60, `Invalid hizb ${hizb} for ${surah.number}:${ayah.numberInSurah}`);

          const key = `${surah.number}:${ayah.numberInSurah}`;
          assert.ok(!seenAyahs.has(key), `Duplicate ayah found: ${key}`);
          seenAyahs.add(key);
        }
      }

      // إجمالي آيات ورش الكانونية = 6,214 آية
      assert.equal(totalVersesCounted, 6214, 'Total counted verses must equal 6214 in Warsh');
      assert.equal(seenAyahs.size, 6214, 'Total unique verses must equal 6214 in Warsh');
    });
  });

  // 4. فحص عدم التراجع في مصحف حفص (Zero-Regression)
  describe('4. فحص عدم التراجع في مصحف حفص (Regression Test)', () => {
    test('يجب أن تكون مصفوفة توزيع الكلمات على الأحزاب في حفص متطابقة 100% قبل وبعد التعديل', () => {
      const testQueries = ['الله', 'رحمة', 'كتاب', 'يوم', 'الأرض'];

      for (const query of testQueries) {
        const report = computeUnifiedWordComparison(hafsCorpus as unknown as QuranSurahCorpus[], [query], 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs');
        const hizbSummary = computeHizbFrequencyProfile(report.matchingAyahs, [query]);

        const profile = hizbSummary.wordProfiles[0];
        assert.ok(profile, `Profile for query ${query} not found`);

        // فحص أن مجموع ورود الحزب يطابق تماماً إجمالي ورود الكلمة في تقرير حفص
        const sumAcrossAhzab = profile.points.reduce((acc, p) => acc + p.totalCount, 0);
        assert.equal(sumAcrossAhzab, profile.totalOccurrences, 'Sum across Ahzab must equal total occurrences');
        assert.equal(profile.totalOccurrences, report.singleStats[0].totalOccurrences, 'Profile total must match report stats');

        // فحص الحزب 1 و 2 في حفص وفق البحث الإملائي الموحد: يجب أن يبقى ثابتاً لا يتغير إطلاقاً
        if (query === 'الله') {
          assert.equal(profile.points[0].totalCount, 29, 'Hafs Hizb 1 orthographic count for الله must be 29');
          assert.equal(profile.points[1].totalCount, 52, 'Hafs Hizb 2 orthographic count for الله must be 52');
        }
      }
    });
  });

  // 5. التحقق الفعلي من تكامل بيانات واجهة LexicalHizbSimulator ومطابقة الشواهد
  describe('5. التحقق الفعلي من وصول البيانات المصححة إلى واجهة LexicalHizbSimulator', () => {
    test('يجب أن تعكس بيانات المنحنى البياني وبطاقات المعاينة وقوائم الشواهد الآية 2:74 في الحزب 2 لمصحف ورش', () => {
      const report = computeUnifiedWordComparison(madaniCorpus as unknown as QuranSurahCorpus[], ['الله'], 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'warsh');
      
      // 1. فحص كائن المطابقة WordAyahMatch المار عبر مسار الفهرسة
      const match2_74 = report.matchingAyahs.find(a => a.surahNumber === 2 && a.verseNumber === 74);
      assert.ok(match2_74, 'Match 2:74 must be found');
      assert.deepEqual(match2_74?.numberInHafs, [75], 'numberInHafs for 2:74 must be [75]');

      // 2. محاكاة حساب LexicalHizbSimulator summary
      const summary = computeHizbFrequencyProfile(report.matchingAyahs, report.words, madaniCorpus as unknown as QuranSurahCorpus[]);
      const profile = summary.wordProfiles.find(p => p.word === 'الله')!;
      assert.ok(profile, 'Profile for الله must exist');

      // 3. التحقق من نقاط الرسم البياني للأحزاب (Points for SVG Chart)
      const hizb1Point = profile.points[0]; // Hizb 1
      const hizb2Point = profile.points[1]; // Hizb 2

      // الآية 2:74 يجب أن تظهر في الحزب 2 ولا تظهر في الحزب 1
      const inHizb1Matches = hizb1Point.ayahMatches.some(a => a.surahNumber === 2 && a.verseNumber === 74);
      const inHizb2Matches = hizb2Point.ayahMatches.some(a => a.surahNumber === 2 && a.verseNumber === 74);
      assert.equal(inHizb1Matches, false, 'Warsh 2:74 must NOT appear in Hizb 1 ayahMatches');
      assert.equal(inHizb2Matches, true, 'Warsh 2:74 MUST appear in Hizb 2 ayahMatches');

      // 4. التحقق من بطاقة المعاينة وتفاصيل السور (Contributing Surahs Breakdown)
      const surah2InHizb2 = hizb2Point.surahBreakdown.find(s => s.surahNumber === 2);
      assert.ok(surah2InHizb2, 'Surah 2 must be listed in Hizb 2 breakdown');
      const v74Entry = surah2InHizb2?.verses.find(v => v.verseNumber === 74);
      assert.ok(v74Entry, 'Verse 74 must be present in Hizb 2 contributing verses list');
      assert.equal(v74Entry?.count, 1, 'Verse 74 must contribute 1 occurrence of الله');
    });

    test('يجب أن تعكس بيانات المنحنى وبطاقات المعاينة الآيتين 5:27 و 5:28 في الحزب 11 بدلاً من الحزب 12 في ورش', () => {
      const report = computeUnifiedWordComparison(madaniCorpus as unknown as QuranSurahCorpus[], ['رب'], 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'warsh');
      const summary = computeHizbFrequencyProfile(report.matchingAyahs, report.words, madaniCorpus as unknown as QuranSurahCorpus[]);
      const profile = summary.wordProfiles.find(p => p.word === 'رب')!;
      assert.ok(profile, 'Profile for رب must exist');

      const hizb11Point = profile.points[10]; // Hizb 11 (index 10)
      const hizb12Point = profile.points[11]; // Hizb 12 (index 11)

      // الآية 5:27 ﴿قَالَ رَبِّ إِنِّي لَا أَمْلِكُ إِلَّا نَفْسِي...﴾
      const v27InHizb11 = hizb11Point.ayahMatches.some(a => a.surahNumber === 5 && a.verseNumber === 27);
      const v27InHizb12 = hizb12Point.ayahMatches.some(a => a.surahNumber === 5 && a.verseNumber === 27);
      assert.equal(v27InHizb11, true, 'Warsh 5:27 MUST appear in Hizb 11');
      assert.equal(v27InHizb12, false, 'Warsh 5:27 must NOT appear in Hizb 12');

      // فحص قائمة تفصيل السور (surahBreakdown) في الحزب 11
      const surah5InHizb11 = hizb11Point.surahBreakdown.find(s => s.surahNumber === 5);
      assert.ok(surah5InHizb11, 'Surah 5 must contribute to Hizb 11');
      const v27InBreakdown = surah5InHizb11?.verses.find(v => v.verseNumber === 27);
      assert.ok(v27InBreakdown, 'Verse 5:27 must be in Hizb 11 verses list');
    });
  });

});
