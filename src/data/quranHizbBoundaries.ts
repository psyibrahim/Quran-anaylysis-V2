/**
 * Quran 60 Ahzab Canonical Boundaries & Verse Mapping
 * 
 * Based on the authoritative standard King Fahd Complex Mushaf and Tanzil canonical Quran metadata.
 * Every quarter (Rub') and Hizb has exact, verified starting coordinates (surahNumber, startAyah).
 */

export interface HizbDefinition {
  hizb: number;
  juz: number;
  surahNumber: number;
  surahName: string;
  startAyah: number;
  firstWords: string;
}

export const QURAN_60_AHZAB: HizbDefinition[] = [
  { hizb: 1, juz: 1, surahNumber: 1, surahName: "سُورَةُ ٱلْفَاتِحَةِ", startAyah: 1, firstWords: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" },
  { hizb: 2, juz: 1, surahNumber: 2, surahName: "سُورَةُ البَقَرَةِ", startAyah: 75, firstWords: "أَفَتَطْمَعُونَ أَنْ يُؤْمِنُوا لَكُمْ" },
  { hizb: 3, juz: 2, surahNumber: 2, surahName: "سُورَةُ البَقَرَةِ", startAyah: 142, firstWords: "سَيَقُولُ السُّفَهَاءُ مِنَ النَّاسِ مَا وَلَّاهُمْ" },
  { hizb: 4, juz: 2, surahNumber: 2, surahName: "سُورَةُ البَقَرَةِ", startAyah: 203, firstWords: "وَاذْكُرُوا اللَّهَ فِي أَيَّامٍ مَعْدُودَاتٍ" },
  { hizb: 5, juz: 3, surahNumber: 2, surahName: "سُورَةُ البَقَرَةِ", startAyah: 253, firstWords: "تِلْكَ الرُّسُلُ فَضَّلْنَا بَعْضَهُمْ عَلَىٰ بَعْضٍ" },
  { hizb: 6, juz: 3, surahNumber: 3, surahName: "سُورَةُ آلِ عِمۡرَانَ", startAyah: 15, firstWords: "قُلْ أَؤُنَبِّئُكُمْ بِخَيْرٍ مِنْ ذَٰلِكُمْ" },
  { hizb: 7, juz: 4, surahNumber: 3, surahName: "سُورَةُ آلِ عِمۡرَانَ", startAyah: 93, firstWords: "كُلُّ الطَّعَامِ كَانَ حِلًّا لِبَنِي إِسْرَائِيلَ" },
  { hizb: 8, juz: 4, surahNumber: 3, surahName: "سُورَةُ آلِ عِمۡرَانَ", startAyah: 171, firstWords: "يَسْتَبْشِرُونَ بِنِعْمَةٍ مِنَ اللَّهِ وَفَضْلٍ" },
  { hizb: 9, juz: 5, surahNumber: 4, surahName: "سُورَةُ النِّسَاءِ", startAyah: 24, firstWords: "وَالْمُحْصَنَاتُ مِنَ النِّسَاءِ إِلَّا مَا مَلَكَتْ" },
  { hizb: 10, juz: 5, surahNumber: 4, surahName: "سُورَةُ النِّسَاءِ", startAyah: 88, firstWords: "فَمَا لَكُمْ فِي الْمُنَافِقِينَ فِئَتَيْنِ" },
  { hizb: 11, juz: 6, surahNumber: 4, surahName: "سُورَةُ النِّسَاءِ", startAyah: 148, firstWords: "لَا يُحِبُّ اللَّهُ الْجَهْرَ بِالسُّوءِ مِنَ الْقَوْلِ" },
  { hizb: 12, juz: 6, surahNumber: 5, surahName: "سُورَةُ المَائـِدَةِ", startAyah: 27, firstWords: "وَاتْلُ عَلَيْهِمْ نَبَأَ ابْنَيْ آدَمَ بِالْحَقِّ" },
  { hizb: 13, juz: 7, surahNumber: 5, surahName: "سُورَةُ المَائـِدَةِ", startAyah: 82, firstWords: "لَتَجِدَنَّ أَشَدَّ النَّاسِ عَدَاوَةً لِلَّذِينَ آمَنُوا" },
  { hizb: 14, juz: 7, surahNumber: 6, surahName: "سُورَةُ الأَنۡعَامِ", startAyah: 36, firstWords: "إِنَّمَا يَسْتَجِيبُ الَّذِينَ يَسْمَعُونَ" },
  { hizb: 15, juz: 8, surahNumber: 6, surahName: "سُورَةُ الأَنۡعَامِ", startAyah: 111, firstWords: "وَلَوْ أَنَّنَا نَزَّلْنَا إِلَيْهِمُ الْمَلَائِكَةَ" },
  { hizb: 16, juz: 8, surahNumber: 7, surahName: "سُورَةُ الأَعۡرَافِ", startAyah: 1, firstWords: "المص ۚ كِتَابٌ أُنْزِلَ إِلَيْكَ" },
  { hizb: 17, juz: 9, surahNumber: 7, surahName: "سُورَةُ الأَعۡرَافِ", startAyah: 88, firstWords: "قَالَ الْمَلَأُ الَّذِينَ اسْتَكْبَرُوا مِنْ قَوْمِهِ" },
  { hizb: 18, juz: 9, surahNumber: 7, surahName: "سُورَةُ الأَعۡرَافِ", startAyah: 171, firstWords: "وَإِذْ نَتَقْنَا الْجَبَلَ فَوْقَهُمْ كَأَنَّهُ ظُلَّةٌ" },
  { hizb: 19, juz: 10, surahNumber: 8, surahName: "سُورَةُ الأَنفَالِ", startAyah: 41, firstWords: "وَاعْلَمُوا أَنَّمَا غَنِمْتُمْ مِنْ شَيْءٍ" },
  { hizb: 20, juz: 10, surahNumber: 9, surahName: "سُورَةُ التَّوۡبَةِ", startAyah: 34, firstWords: "يَا أَيُّهَا الَّذِينَ آمَنُوا إِنَّ كَثِيرًا مِنَ الْأَحْبَارِ" },
  { hizb: 21, juz: 11, surahNumber: 9, surahName: "سُورَةُ التَّوۡبَةِ", startAyah: 93, firstWords: "إِنَّمَا السَّبِيلُ عَلَى الَّذِينَ يَسْتَأْذِنُونَكَ" },
  { hizb: 22, juz: 11, surahNumber: 10, surahName: "سُورَةُ يُونُسَ", startAyah: 26, firstWords: "لِلَّذِينَ أَحْسَنُوا الْحُسْنَىٰ وَزِيَادَةٌ" },
  { hizb: 23, juz: 12, surahNumber: 11, surahName: "سُورَةُ هُودٍ", startAyah: 6, firstWords: "وَمَا مِنْ دَابَّةٍ فِي الْأَرْضِ إِلَّا عَلَى اللَّهِ رِزْقُهَا" },
  { hizb: 24, juz: 12, surahNumber: 11, surahName: "سُورَةُ هُودٍ", startAyah: 84, firstWords: "وَإِلَىٰ مَدْيَنَ أَخَاهُمْ شُعَيْبًا" },
  { hizb: 25, juz: 13, surahNumber: 12, surahName: "سُورَةُ يُوسُفَ", startAyah: 53, firstWords: "وَمَا أُبَرِّئُ نَفْسِي ۚ إِنَّ النَّفْسَ لَأَمَّارَةٌ بِالسُّوءِ" },
  { hizb: 26, juz: 13, surahNumber: 13, surahName: "سُورَةُ الرَّعۡدِ", startAyah: 19, firstWords: "أَفَمَنْ يَعْلَمُ أَنَّمَا أُنْزِلَ إِلَيْكَ مِنْ رَبِّكَ الْحَقُّ" },
  { hizb: 27, juz: 14, surahNumber: 15, surahName: "سُورَةُ الحِجۡرِ", startAyah: 1, firstWords: "الر ۚ تِلْكَ آيَاتُ الْكِتَابِ وَقُرْآنٍ مُبِينٍ" },
  { hizb: 28, juz: 14, surahNumber: 16, surahName: "سُورَةُ النَّحۡلِ", startAyah: 51, firstWords: "وَقَالَ اللَّهُ لَا تَتَّخِذُوا إِلَٰهَيْنِ اثْنَيْنِ" },
  { hizb: 29, juz: 15, surahNumber: 17, surahName: "سُورَةُ الإِسۡرَاءِ", startAyah: 1, firstWords: "سُبْحَانَ الَّذِي أَسْرَىٰ بِعَبْدِهِ لَيْلًا" },
  { hizb: 30, juz: 15, surahNumber: 17, surahName: "سُورَةُ الإِسۡرَاءِ", startAyah: 99, firstWords: "أَوَلَمْ يَرَوْا أَنَّ اللَّهَ الَّذِي خَلَقَ السَّمَاوَاتِ" },
  { hizb: 31, juz: 16, surahNumber: 18, surahName: "سُورَةُ الكَهۡفِ", startAyah: 75, firstWords: "قَالَ أَلَمْ أَقُلْ لَكَ إِنَّكَ لَنْ تَسْتَطِيعَ مَعِيَ صَبْرًا" },
  { hizb: 32, juz: 16, surahNumber: 20, surahName: "سُورَةُ طه", startAyah: 1, firstWords: "طه ۚ مَا أَنْزَلْنَا عَلَيْكَ الْقُرْآنَ لِتَشْقَىٰ" },
  { hizb: 33, juz: 17, surahNumber: 21, surahName: "سُورَةُ الأَنبِيَاءِ", startAyah: 1, firstWords: "اقْتَرَبَ لِلنَّاسِ حِسَابُهُمْ وَهُمْ فِي غَفْلَةٍ مُعْرِضُونَ" },
  { hizb: 34, juz: 17, surahNumber: 22, surahName: "سُورَةُ الحَجِّ", startAyah: 1, firstWords: "يَا أَيُّهَا النَّاسُ اتَّقُوا رَبَّكُمْ ۚ إِنَّ زَلْزَلَةَ السَّاعَةِ" },
  { hizb: 35, juz: 18, surahNumber: 23, surahName: "سُورَةُ المُؤۡمِنُونَ", startAyah: 1, firstWords: "قَدْ أَفْلَحَ الْمُؤْمِنُونَ" },
  { hizb: 36, juz: 18, surahNumber: 24, surahName: "سُورَةُ النُّورِ", startAyah: 21, firstWords: "يَا أَيُّهَا الَّذِينَ آمَنُوا لَا تَتَّبِعُوا خُطُوَاتِ الشَّيْطَانِ" },
  { hizb: 37, juz: 19, surahNumber: 25, surahName: "سُورَةُ الفُرۡقَانِ", startAyah: 21, firstWords: "وَقَالَ الَّذِينَ لَا يَرْجُونَ لِقَاءَنَا لَوْلَا أُنْزِلَ عَلَيْنَا" },
  { hizb: 38, juz: 19, surahNumber: 26, surahName: "سُورَةُ الشُّعَرَاءِ", startAyah: 111, firstWords: "قَالُوا أَنُؤْمِنُ لَكَ وَاتَّبَعَكَ الْأَرْذَلُونَ" },
  { hizb: 39, juz: 20, surahNumber: 27, surahName: "سُورَةُ النَّمۡلِ", startAyah: 56, firstWords: "فَمَا كَانَ جَوَابَ قَوْمِهِ إِلَّا أَنْ قَالُوا" },
  { hizb: 40, juz: 20, surahNumber: 28, surahName: "سُورَةُ القَصَصِ", startAyah: 51, firstWords: "وَلَقَدْ وَصَّلْنَا لَهُمُ الْقَوْلَ لَعَلَّهُمْ يَتَذَكَّرُونَ" },
  { hizb: 41, juz: 21, surahNumber: 29, surahName: "سُورَةُ العَنكَبُوتِ", startAyah: 46, firstWords: "وَلَا تُجَادِلُوا أَهْلَ الْكِتَابِ إِلَّا بِالَّتِي هِيَ أَحْسَنُ" },
  { hizb: 42, juz: 21, surahNumber: 31, surahName: "سُورَةُ لُقۡمَانَ", startAyah: 22, firstWords: "وَمَنْ يُسْلِمْ وَجْهَهُ إِلَى اللَّهِ وَهُوَ مُحْسِنٌ" },
  { hizb: 43, juz: 22, surahNumber: 33, surahName: "سُورَةُ الأَحۡزَابِ", startAyah: 31, firstWords: "وَمَنْ يَقْنُتْ مِنْكُنَّ لِلَّهِ وَرَسُولِهِ وَتَعْمَلْ صَالِحًا" },
  { hizb: 44, juz: 22, surahNumber: 34, surahName: "سُورَةُ سَبَإٍ", startAyah: 24, firstWords: "قُلْ مَنْ يَرْزُقُكُمْ مِنَ السَّمَاوَاتِ وَالْأَرْضِ" },
  { hizb: 45, juz: 23, surahNumber: 36, surahName: "سُورَةُ يسٓ", startAyah: 28, firstWords: "وَمَا أَنْزَلْنَا عَلَىٰ قَوْمِهِ مِنْ بَعْدِهِ مِنْ جُنْدٍ" },
  { hizb: 46, juz: 23, surahNumber: 37, surahName: "سُورَةُ الصَّافَّاتِ", startAyah: 145, firstWords: "فَنَبَذْنَاهُ بِالْعَرَاءِ وَهُوَ سَقِيمٌ" },
  { hizb: 47, juz: 24, surahNumber: 39, surahName: "سُورَةُ الزُّمَرِ", startAyah: 32, firstWords: "فَمَنْ أَظْلَمُ مِمَّنْ كَذَبَ عَلَى اللَّهِ وَكَذَّبَ بِالصِّدْقِ" },
  { hizb: 48, juz: 24, surahNumber: 40, surahName: "سُورَةُ غَافِرٍ", startAyah: 41, firstWords: "وَيَا قَوْمِ مَا لِي أَدْعُوكُمْ إِلَى النَّجَاةِ وَتَدْعُونَنِي" },
  { hizb: 49, juz: 25, surahNumber: 41, surahName: "سُورَةُ فُصِّلَتۡ", startAyah: 47, firstWords: "إِلَيْهِ يُرَدُّ عِلْمُ السَّاعَةِ ۚ وَمَا تَخْرُجُ مِنْ ثَمَرَاتٍ" },
  { hizb: 50, juz: 25, surahNumber: 43, surahName: "سُورَةُ الزُّخۡرُفِ", startAyah: 24, firstWords: "قَالَ أَوَلَوْ جِئْتُكُمْ بِأَهْدَىٰ مِمَّا وَجَدْتُمْ عَلَيْهِ" },
  { hizb: 51, juz: 26, surahNumber: 46, surahName: "سُورَةُ الأَحۡقَافِ", startAyah: 1, firstWords: "حم ۚ تَنْزِيلُ الْكِتَابِ مِنَ اللَّهِ الْعَزِيزِ الْحَكِيمِ" },
  { hizb: 52, juz: 26, surahNumber: 48, surahName: "سُورَةُ الفَتۡحِ", startAyah: 18, firstWords: "لَقَدْ رَضِيَ اللَّهُ عَنِ الْمُؤْمِنِينَ إِذْ يُبَايِعُونَكَ" },
  { hizb: 53, juz: 27, surahNumber: 51, surahName: "سُورَةُ الذَّارِيَاتِ", startAyah: 31, firstWords: "قَالَ فَمَا خَطْبُكُمْ أَيُّهَا الْمُرْسَلُونَ" },
  { hizb: 54, juz: 27, surahNumber: 55, surahName: "سُورَةُ الرَّحۡمَٰن", startAyah: 1, firstWords: "الرَّحْمَٰنُ ۚ عَلَّمَ الْقُرْآنَ ۚ خَلَقَ الْإِنْسَانَ" },
  { hizb: 55, juz: 28, surahNumber: 58, surahName: "سُورَةُ المُجَادلَةِ", startAyah: 1, firstWords: "قَدْ سَمِعَ اللَّهُ قَوْلَ الَّتِي تُجَادِلُكَ فِي زَوْجِهَا" },
  { hizb: 56, juz: 28, surahNumber: 62, surahName: "سُورَةُ الجُمُعَةِ", startAyah: 1, firstWords: "يُسَبِّحُ لِلَّهِ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ" },
  { hizb: 57, juz: 29, surahNumber: 67, surahName: "سُورَةُ المُلۡكِ", startAyah: 1, firstWords: "تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ" },
  { hizb: 58, juz: 29, surahNumber: 72, surahName: "سُورَةُ الجِنِّ", startAyah: 1, firstWords: "قُلْ أُوحِيَ إِلَيَّ أَنَّهُ اسْتَمَعَ نَفَرٌ مِنَ الْجِنِّ" },
  { hizb: 59, juz: 30, surahNumber: 78, surahName: "سُورَةُ النَّبَإِ", startAyah: 1, firstWords: "عَمَّ يَتَسَاءَلُونَ ۚ عَنِ النَّبَإِ الْعَظِيمِ" },
  { hizb: 60, juz: 30, surahNumber: 87, surahName: "سُورَةُ الأَعۡلَىٰ", startAyah: 1, firstWords: "سَبِّحِ اسْمَ رَبِّكَ الْأَعْلَى ۚ الَّذِي خَلَقَ فَسَوَّىٰ" }
];

/**
 * Returns the exact Hizb number (1 to 60) for any given Quranic verse (surahNumber, verseNumber).
 * 
 * Works deterministically for both Kufi (Hafs) and Madani (Warsh) corpora:
 * If an optional numberInHafs array is provided (available in Madani corpus), the first Hafs verse number
 * is prioritized for absolute alignment with standard Uthmani Hizb boundaries.
 */
export function getHizbForVerse(
  surahNumber: number,
  verseNumber: number,
  numberInHafs?: number[]
): number {
  const effectiveVerse = (numberInHafs && numberInHafs.length > 0) ? numberInHafs[0] : verseNumber;

  // Search backwards through the 60 Ahzab starting points
  for (let i = QURAN_60_AHZAB.length - 1; i >= 0; i--) {
    const boundary = QURAN_60_AHZAB[i];
    if (
      surahNumber > boundary.surahNumber ||
      (surahNumber === boundary.surahNumber && effectiveVerse >= boundary.startAyah)
    ) {
      return boundary.hizb;
    }
  }

  return 1;
}

/**
 * Retrieve metadata for a specific Hizb (1 to 60)
 */
export function getHizbMetadata(hizbNumber: number): HizbDefinition {
  const clamped = Math.max(1, Math.min(60, Math.round(hizbNumber)));
  return QURAN_60_AHZAB[clamped - 1];
}
