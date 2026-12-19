import {
  QuranSurahCorpus,
  analyzeWawToken,
  tokenizeOriginalQuranWords,
} from '../src/utils/statisticalStandardsEngine';

export const LEADING_CONTROL_RE = /^[\u200F\uFEFF]+/;
export const COMBINING_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/;
export const STRIP_ALL_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/g;

export function stripTashkeel(s: string): string {
  return s.replace(STRIP_ALL_RE, '');
}

export function normPlain(s: string): string {
  return stripTashkeel(s).replace(/ٱ/g, 'ا').replace(/[ےى]/g, 'ي');
}

export function getLeadingMarks(word: string): string {
  let m = '';
  for (const ch of word.slice(1)) {
    if (COMBINING_RE.test(ch)) m += ch;
    else break;
  }
  return m;
}

/**
 * Extracts combining marks belonging strictly to the 2nd base letter.
 * Stops before tatweel (U+0640) or combining hamza above (U+0654) so that
 * marks on a subsequent hamza seat (e.g. وَتُـْٔوِىٓ at 33:51:4) are NOT
 * misattributed to the 2nd consonant.
 */
export function getStrictSecondLetterMarks(word: string): string {
  let i = 1;
  while (i < word.length && COMBINING_RE.test(word[i])) i++;
  if (i >= word.length) return '';
  i++;
  let m = '';
  while (i < word.length && COMBINING_RE.test(word[i])) {
    if (word[i] === '\u0640' || word[i] === '\u0654') break;
    m += word[i];
    i++;
  }
  return m;
}

/**
 * Verified unvocalized Waw-initial Arabic root lexicon (فاء الكلمة واو) used ONLY
 * to separate lexicon-matched root candidates (`root_waw_lexicon_candidate`) from
 * diacritically confirmed roots (`confirmed_root_waw`).
 */
export const ROOT_WAW_STEMS = new Set<string>([
  'ولد', 'ولدا', 'ولدها', 'ولده', 'ولدهم', 'ولدك', 'ولدكم', 'ولدنا', 'ولدى', 'ولدت', 'ولدان', 'ولدين', 'ولدته',
  'والد', 'والدا', 'والده', 'والدها', 'والديه', 'والدين', 'والدة', 'والدت', 'والدتك', 'والدكم', 'والدهم',
  'وحد', 'وحدا', 'وحدة', 'وحده', 'وحدهم', 'وحدهن', 'وحدك', 'وحدكم', 'وحدنا',
  'وجد', 'وجدا', 'وجدت', 'وجدتم', 'وجدتن', 'وجدنا', 'وجده', 'وجدها', 'وجدهم', 'وجدكم', 'وجدك', 'وجدوا', 'وجدوه', 'وجدوها', 'وجدوك',
  'وجه', 'وجها', 'وجهه', 'وجهها', 'وجههم', 'وجهك', 'وجهكم', 'وجهنا', 'وجهى', 'وجهي', 'وجهة', 'وجهت', 'وجهتم', 'وجهوا', 'وجوه', 'وجوهه', 'وجوههم', 'وجوهكم', 'وجوهنا', 'وجهين',
  'وعد', 'وعدا', 'وعده', 'وعدها', 'وعدهم', 'وعدك', 'وعدكم', 'وعدنا', 'وعدت', 'وعدتن', 'وعدتم', 'وعدوا', 'وعدنى', 'وعدني', 'وعدو',
  'وعظ', 'وعظه', 'وعظهم', 'وعظكم', 'وعظت', 'وعظتنا', 'وعظني',
  'وعى', 'وعت', 'وعا', 'وعاء', 'وعيه', 'وعيها',
  'وقع', 'وقعت', 'وقعا', 'وقعة', 'وقوع', 'واقع', 'واقعة',
  'وقف', 'وقفوا', 'وقفنا', 'وقفه', 'وقفهم',
  'وقر', 'وقرا', 'وقره', 'وقرهم', 'وقركم', 'وقرت',
  'وقت', 'وقتها', 'وقته', 'وقتهم', 'وقتك', 'وقتت',
  'وصي', 'وصية', 'وصيته', 'وصيتهم', 'وصيكم', 'وصى', 'وصىكم', 'وصينا', 'وصيت', 'وصاه', 'وصاهم', 'وصاكم',
  'وصف', 'وصفهم', 'وصفت', 'وصفوا',
  'وصل', 'وصله', 'وصلنا', 'وصلت', 'وصلوا', 'وصلها',
  'وضع', 'وضعت', 'وضعنا', 'وضعها', 'وضعه', 'وضعهم', 'وضعكم', 'وضعوا',
  'وفي', 'وفى', 'وفيا', 'وفاء', 'وفاه', 'وفوا', 'وفيت', 'وفينا',
  'وقي', 'وقى', 'وقاك', 'وقاهم', 'وقانا', 'وقيت', 'وقينا',
  'وهب', 'وهبنا', 'وهبت', 'وهبها', 'وهبه', 'وهبهم', 'وهبك', 'وهبني', 'وهبنى', 'وهاب',
  'وهن', 'وهنت', 'وهنا',
  'وسع', 'وسعا', 'وسعه', 'وسعها', 'وسعهم', 'وسعك', 'وسعكم', 'وسعت', 'واسع', 'واسعة',
  'وزر', 'وزرا', 'وزره', 'وزرها', 'وزرهم', 'وزركم', 'وازرة',
  'ورث', 'ورثه', 'ورثها', 'ورثهم', 'ورثت', 'ورثة', 'وراثة',
  'ورد', 'وردا', 'ورده', 'وردها', 'وردت', 'وردتم', 'وردوا', 'وارد', 'واردة',
  'ورق', 'ورقة', 'ورقها', 'ورقهم', 'ورقكم',
  'وراء', 'ورائه', 'ورائها', 'ورائهم', 'ورائكم', 'ورائك', 'ورائى', 'ورائي',
  'ولي', 'ولى', 'وليا', 'وليه', 'وليها', 'وليهم', 'وليك', 'وليكم', 'ولينا', 'وليت', 'وليتم', 'ولوا', 'ولوه', 'ولوهن', 'وليى', 'ولاية', 'وليته', 'وليتهم', 'ولاهم', 'ولاكم', 'ولايتهم', 'ولاته',
  'وابل', 'وبل', 'وبال', 'وبالا', 'وباله', 'وبالها', 'وبالهم',
  'وثن', 'وثنا', 'وثق', 'وثقا', 'وثقت', 'وثقه',
  'ود', 'ودا', 'ودت', 'ودوا', 'ودع', 'ودعك', 'ودق', 'ودقا', 'ودي', 'ودية',
  'وسم', 'وسط', 'وسطا', 'وسطه', 'وسطها', 'وسطهم', 'وسطت', 'وسطى',
  'وسق', 'وسقت', 'وسقها',
  'ويل', 'ويلا', 'ويله', 'ويلها', 'ويلهم', 'ويلك', 'ويلكم', 'ويلنا', 'ويلتى', 'ويلتي',
  'واد', 'وادي', 'وادى', 'واديها',
  'وحي', 'وحى', 'وحيا', 'وحيه', 'وحيها', 'وحيهم', 'وحيك',
  'وحش', 'وحشا', 'وحشها',
  'وجل', 'وجلت', 'وجلا',
  'وزن', 'وزنا', 'وزنه', 'وزنها', 'وزنهم', 'وزنكم',
  'وفد', 'وفدا',
  'وكز', 'وكزه',
  'وكل', 'وكيل', 'وكيلا', 'وكيله', 'وكلنا', 'وكلت', 'وكلاء',
  'وطئ', 'وطء', 'وطأ', 'وطرا', 'وطرها', 'وطره',
  'واجف', 'واجفة', 'واحدة', 'واحد', 'واحدا', 'وار', 'واري', 'واسطة', 'واسط', 'واصبا', 'واصب', 'واضع', 'واضعات', 'واعد', 'واعدنا', 'واعظ', 'واعظين', 'واقف', 'وال', 'والى', 'والي', 'واليا', 'واليه', 'واله', 'والهم', 'واني', 'واه', 'واهية', 'واهي', 'وباء', 'وتد', 'وتر', 'وترا', 'وتين', 'وتينه', 'وتينها', 'وثاق', 'وثاقه', 'وثاقهم', 'وحوش', 'ودود', 'ودودا', 'وراد', 'وراق', 'وزير', 'وزيرا', 'وزراء', 'وسيلة', 'وسوس', 'وسواسا', 'وسواس', 'وصاب', 'وصاف', 'وصد', 'وصيد', 'وضاح', 'وضيع', 'وطءا', 'وعيد', 'وعيده', 'وعيدها', 'وعيدك', 'وعيدنا', 'وقاد', 'وقود', 'وقودها', 'وقار', 'وقارا', 'ولج', 'ولجة', 'وليجة', 'وليجه', 'ولدان', 'وليد', 'وهاء', 'وهاج', 'وهاجا', 'وهنان',
]);

/**
 * Exact occurrence IDs (`reading:surah:ayah:wordIndex`) where an unsplit word is
 * proven NOT to have a root-initial waw, despite colliding with `ROOT_WAW_STEMS`
 * or the legacy tatweel-skipping `getSecondLetterMarks`.
 * Note: Warsh 40:37:14 (وَصَدَّ) is already split by `analyzeWawToken`.
 */
export const VERIFIED_NON_ROOT_UNSPLIT_OVERRIDES = new Set<string>([
  'Hafs:2:217:10',  'Warsh:2:215:10',  // وَصَدٌّ (وَ + صَدٌّ)
  'Hafs:40:37:14',                     // وَصُدَّ (وَ + صُدَّ)
  'Hafs:4:63:9',    'Warsh:4:62:9',    // وَعِظْهُمْ (وَ + عِظْهُمْ)
  'Hafs:4:92:15',   'Warsh:4:91:15',   // وَدِيَةٌ (وَ + دِيَةٌ)
  'Hafs:5:6:56',    'Warsh:5:7:56',    // وَلِيُتِمَّ (وَ + لِ + يُتِمَّ)
  'Hafs:9:103:7',   'Warsh:9:104:7',   // وَصَلِّ (وَ + صَلِّ)
  'Hafs:17:64:13',  'Warsh:17:64:13',  // وَعِدْهُمْ (وَ + عِدْهُمْ)
  'Hafs:19:94:2',   'Warsh:19:95:2',   // وَعَدَّهُمْ (وَ + عَدَّهُمْ)
  'Hafs:33:48:4',   'Warsh:33:48:4',   // وَدَعْ / وَدَعَ (وَ + دَعْ)
  'Hafs:33:51:4',   'Warsh:33:51:4',   // وَتُـْٔوِىٓ / وَتُــْٔوِےٓ (وَ + تُؤْوِي)
  'Warsh:65:4:0',   'Warsh:65:4:11',   // وَال۪ےْ (وَ + الّ۪ے = واللائي)
]);

/** Compound interjection وَيْ + كَأَنَّ (not a waw-initial triliteral root) */
export const COMPOUND_INTERJECTION_OVERRIDES = new Set<string>([
  'Hafs:28:82:6',   'Hafs:28:82:22',   // وَيْكَأَنَّ / وَيْكَأَنَّهُۥ
  'Warsh:28:82:6',  'Warsh:28:82:22',
]);

export const PRIMARY_OATH_SITES_HAFS: Array<[number, number, string]> = [
  [4, 65, 'وربك'],
  [6, 23, 'والله'],
  [6, 30, 'وربنا'],
  [10, 53, 'وربي'],
  [34, 3, 'وربي'],
  [36, 2, 'والقرءان'],
  [37, 1, 'والصفت'],
  [38, 1, 'والقرءان'],
  [43, 2, 'والكتب'],
  [44, 2, 'والكتب'],
  [46, 34, 'وربنا'],
  [50, 1, 'والقرءان'],
  [51, 1, 'والذريت'],
  [51, 7, 'والسماء'],
  [52, 1, 'والطور'],
  [53, 1, 'والنجم'],
  [64, 7, 'وربي'],
  [68, 1, 'والقلم'],
  [74, 32, 'والقمر'],
  [77, 1, 'والمرسلت'],
  [79, 1, 'والنزعت'],
  [85, 1, 'والسماء'],
  [86, 1, 'والسماء'],
  [86, 11, 'والسماء'],
  [89, 1, 'والفجر'],
  [91, 1, 'والشمس'],
  [92, 1, 'واليل'],
  [93, 1, 'والضحي'],
  [95, 1, 'والتين'],
  [100, 1, 'والعديت'],
  [103, 1, 'والعصر'],
];

export type UnsplitWawCategory =
  | 'confirmed_root_waw'
  | 'root_waw_lexicon_candidate'
  | 'possible_unsplit_prefix_candidate'
  | 'other_unresolved';

export type InitialWawCategory =
  | 'split_non_oath'
  | 'split_primary_oath'
  | UnsplitWawCategory;

export function buildPlainNonWawSet(corpora: QuranSurahCorpus[][]): Set<string> {
  const plainNonWaw = new Set<string>();
  for (const corpus of corpora) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
          const p = normPlain(w);
          if (!p.startsWith('و') && p.length > 0) plainNonWaw.add(p);
        }
      }
    }
  }
  return plainNonWaw;
}

export interface ClassifiedWawOccurrence {
  occurrenceId: string;
  surah: number;
  ayah: number;
  wordIndex: number;
  rawToken: string;
  plainToken: string;
  isSplitByEngine: boolean;
  category: InitialWawCategory;
}

/**
 * Single mutually-exclusive reference classifier shared across Phase 1 and Phase 3 audits.
 * Every initial-Waw word occurrence enters EXACTLY ONE category.
 */
export function classifyAllInitialWawOccurrences(
  label: 'Hafs' | 'Warsh',
  corpus: QuranSurahCorpus[],
  plainNonWaw: Set<string>
): ClassifiedWawOccurrence[] {
  const results: ClassifiedWawOccurrence[] = [];

  for (const s of corpus) {
    for (const a of s.ayahs) {
      const primaryOathsInAyah = PRIMARY_OATH_SITES_HAFS.filter(([sn, ha]) => {
        if (sn !== s.number) return false;
        if (label === 'Hafs') return ha === a.numberInSurah;
        const nh = (a as { numberInHafs?: number[] }).numberInHafs;
        return Array.isArray(nh) && nh.includes(ha);
      });

      const words = tokenizeOriginalQuranWords(a.textUthmani);
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const clean = w.replace(LEADING_CONTROL_RE, '');
        if (!clean.startsWith('و')) continue;

        const occId = `${label}:${s.number}:${a.numberInSurah}:${wi}`;
        const p = normPlain(clean);
        const analysis = analyzeWawToken(w);
        const isSplitByEngine = analysis.wawPrefix;

        let category: InitialWawCategory;
        if (isSplitByEngine) {
          const isPrimaryOath = primaryOathsInAyah.some(([, , ep]) => p === ep);
          category = isPrimaryOath ? 'split_primary_oath' : 'split_non_oath';
        } else if (COMPOUND_INTERJECTION_OVERRIDES.has(occId)) {
          category = 'other_unresolved';
        } else if (VERIFIED_NON_ROOT_UNSPLIT_OVERRIDES.has(occId)) {
          category = 'possible_unsplit_prefix_candidate';
        } else {
          const m1 = getLeadingMarks(clean);
          const m2 = getStrictSecondLetterMarks(clean);
          const isDiacriticallyMarkedRoot =
            m1.includes('\u0650') ||
            m1.includes('\u064F') ||
            m1.includes('\u0670') ||
            m2.includes('\u0651') ||
            m2.includes('\u0652') ||
            m2.includes('\u06E1');

          if (isDiacriticallyMarkedRoot) {
            category = 'confirmed_root_waw';
          } else if (ROOT_WAW_STEMS.has(p)) {
            category = 'root_waw_lexicon_candidate';
          } else if (
            /^وبال/.test(p) ||
            /^ولكن/.test(p) ||
            /^وامر/.test(p) ||
            /^وانظر/.test(p) ||
            (p.slice(1).length >= 3 && plainNonWaw.has(p.slice(1)) && !/^و[لجعدصضطظقكهمنى]/.test(p.slice(0, 2)))
          ) {
            category = 'possible_unsplit_prefix_candidate';
          } else {
            category = 'other_unresolved';
          }
        }

        results.push({
          occurrenceId: occId,
          surah: s.number,
          ayah: a.numberInSurah,
          wordIndex: wi,
          rawToken: w,
          plainToken: p,
          isSplitByEngine,
          category,
        });
      }
    }
  }

  return results;
}
