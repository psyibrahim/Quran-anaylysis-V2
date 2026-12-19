import test from 'node:test';
import assert from 'node:assert/strict';
import quranCorpusData from '../src/data/quranCorpus.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import {
  BASELINE_STANDARD_PROFILE,
  QuranSurahCorpus,
  StatisticalStandardProfile,
  splitWawConjunction,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnitsDetailed,
} from '../src/utils/statisticalStandardsEngine';

const hafsCorpus = quranCorpusData as QuranSurahCorpus[];
const warshCorpus = madaniCorpusData as QuranSurahCorpus[];

const WAW_PROFILE: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'audit_phase1_waw_conjunction',
  wordRules: {
    ...BASELINE_STANDARD_PROFILE.wordRules,
    tokenizationStrategy: 'waw_conjunction',
  },
};

const LEADING_CONTROL_RE = /^[\u200F\uFEFF]+/;
const COMBINING_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/;
const STRIP_ALL_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/g;
const ARABIC_LETTER_RE = /[\u0621-\u063A\u0641-\u064A\u0671\u06CC\u06D2]/;

function stripTashkeel(s: string): string {
  return s.replace(STRIP_ALL_RE, '');
}

function normPlain(s: string): string {
  return stripTashkeel(s).replace(/ٱ/g, 'ا').replace(/[ےى]/g, 'ي');
}

function getLeadingMarks(word: string): string {
  let m = '';
  for (const ch of word.slice(1)) {
    if (COMBINING_RE.test(ch)) m += ch;
    else break;
  }
  return m;
}

function getSecondLetterMarks(word: string): string {
  let i = 1;
  while (i < word.length && COMBINING_RE.test(word[i])) i++;
  if (i >= word.length) return '';
  i++;
  let m = '';
  while (i < word.length && COMBINING_RE.test(word[i])) {
    m += word[i];
    i++;
  }
  return m;
}

/**
 * Primary Quranic oath waw sites (واو القسم الابتدائية) — 31 exact positions.
 * Mapped by [surah, hafsAyah] with the expected normalized plain word form so
 * numbering differences between Hafs (Kufi) and Warsh (Madani) resolve accurately.
 */
const PRIMARY_OATH_SITES_HAFS: Array<[number, number, string]> = [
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

/**
 * Explicit verified Waw-initial Arabic root stems (فاء الكلمة واو) appearing in the Quran.
 * Used strictly as an independent audit lexicon; anything ambiguous stays in `unresolved`.
 */
const ROOT_WAW_STEMS = new Set<string>([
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

function countWawGlyphInventory(corpus: QuranSurahCorpus[]) {
  let u0648Total = 0;
  let u0648Initial = 0;
  let u0648Medial = 0;
  let u0648Final = 0;
  let u0624Total = 0;
  let u06E5Total = 0;
  let u06E5SilaHaa = 0;
  let u06E5SilaMeem = 0;
  let u06E5Other = 0;
  let wawJamaaVerbProxy = 0;

  for (const s of corpus) {
    for (const a of s.ayahs) {
      for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
        const clean = w.replace(LEADING_CONTROL_RE, '');
        const plain = normPlain(clean);
        let seenLetters = '';
        const chars = [...clean];
        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i];
          if (ch === '\u0624') u0624Total++;
          else if (ch === '\u06E5') {
            u06E5Total++;
            const afterPlain = stripTashkeel(chars.slice(i + 1).join(''));
            if (afterPlain.length === 0 && seenLetters.endsWith('ه')) u06E5SilaHaa++;
            else if (afterPlain.length === 0 && seenLetters.endsWith('م')) u06E5SilaMeem++;
            else u06E5Other++;
          } else if (ch === '\u0648') {
            u0648Total++;
            const afterPlain = stripTashkeel(chars.slice(i + 1).join(''));
            if (seenLetters.length === 0) u0648Initial++;
            else if (afterPlain.length === 0) u0648Final++;
            else u0648Medial++;
          }
          if (ARABIC_LETTER_RE.test(ch)) seenLetters += ch;
        }
        if (/وا$/.test(plain) && plain.length >= 3 && !/(هو|سو|قو|نو)$/.test(plain.slice(0, -1))) {
          wawJamaaVerbProxy++;
        }
      }
    }
  }
  return {
    u0648Total,
    u0648Initial,
    u0648Medial,
    u0648Final,
    u0624Total,
    u06E5Total,
    u06E5SilaHaa,
    u06E5SilaMeem,
    u06E5Other,
    wawJamaaVerbProxy,
  };
}

test('Phase 1 Waw Audit: Full-corpus Waw glyph inventory in Hafs and Warsh', () => {
  const hafs = countWawGlyphInventory(hafsCorpus);
  const warsh = countWawGlyphInventory(warshCorpus);

  assert.equal(hafs.u0648Total, 24970);
  assert.equal(hafs.u0648Initial, 10074);
  assert.equal(hafs.u0648Medial, 13835);
  assert.equal(hafs.u0648Final, 1061);
  assert.equal(hafs.u0624Total, 706);
  assert.equal(hafs.u06E5Total, 1257);
  assert.equal(hafs.u06E5SilaHaa, 1228);
  assert.equal(hafs.u06E5SilaMeem, 0);
  assert.equal(hafs.u06E5Other, 29);
  assert.equal(hafs.wawJamaaVerbProxy, 2708);

  assert.equal(warsh.u0648Total, 25486);
  assert.equal(warsh.u0648Initial, 10070);
  assert.equal(warsh.u0648Medial, 14357);
  assert.equal(warsh.u0648Final, 1059);
  assert.equal(warsh.u0624Total, 185);
  assert.equal(warsh.u06E5Total, 2142);
  assert.equal(warsh.u06E5SilaHaa, 1226);
  assert.equal(warsh.u06E5SilaMeem, 888);
  assert.equal(warsh.u06E5Other, 28);
  assert.equal(warsh.wawJamaaVerbProxy, 2696);
});

test('Phase 1 Waw Audit: splitWawConjunction post-Phase-2 stats (Phase 1 pre-fix baseline documented in comments)', () => {
  // Phase 1 pre-fix baseline:
  //   Hafs:  vocSplit=8343, vocUnsplit=1731, plainSplit=6244, plainUnsplit=3830, shaddahMutated=18, doubleWawSplit=0/46, lamAmrMissed=26, wasalMissed=5
  //   Warsh: vocSplit=8255, vocUnsplit=1815, plainSplit=5830, plainUnsplit=4240, shaddahMutated=19, doubleWawSplit=0/45, lamAmrMissed=26, wasalMissed=0
  for (const [label, corpus, expected] of [
    [
      'Hafs',
      hafsCorpus,
      {
        vocSplit: 8483,
        vocUnsplit: 1591,
        plainSplit: 6314,
        plainUnsplit: 3760,
        shaddahMutated: 0,
        doubleWawTotal: 46,
        doubleWawSplit: 46,
        lamAmrMissed: 0,
        wasalMissed: 0,
      },
    ],
    [
      'Warsh',
      warshCorpus,
      {
        vocSplit: 8457,
        vocUnsplit: 1613,
        plainSplit: 5930,
        plainUnsplit: 4140,
        shaddahMutated: 0,
        doubleWawTotal: 45,
        doubleWawSplit: 45,
        lamAmrMissed: 0,
        wasalMissed: 0,
      },
    ],
  ] as const) {
    let vocSplit = 0;
    let vocUnsplit = 0;
    let plainSplit = 0;
    let plainUnsplit = 0;
    let shaddahMutated = 0;
    let doubleWawTotal = 0;
    let doubleWawSplit = 0;
    let lamAmrMissed = 0;
    let wasalMissed = 0;

    for (const s of corpus) {
      for (const a of s.ayahs) {
        for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
          const clean = w.replace(LEADING_CONTROL_RE, '');
          if (!clean.startsWith('و')) continue;
          const sp = splitWawConjunction(w);
          const p = normPlain(clean);
          if (sp.length > 1) {
            vocSplit++;
            if (sp.join('') !== w) shaddahMutated++;
          } else {
            vocUnsplit++;
            if (/^وَلْ[يتن]/.test(clean)) lamAmrMissed++;
            if (/^وَسْـَٔل/.test(clean)) wasalMissed++;
          }
          if (p.startsWith('وو')) {
            doubleWawTotal++;
            if (sp.length > 1) doubleWawSplit++;
          }
          if (splitWawConjunction(stripTashkeel(w)).length > 1) plainSplit++;
          else plainUnsplit++;
        }
      }
    }

    assert.equal(vocSplit, expected.vocSplit, `${label} vocSplit`);
    assert.equal(vocUnsplit, expected.vocUnsplit, `${label} vocUnsplit`);
    assert.equal(plainSplit, expected.plainSplit, `${label} plainSplit`);
    assert.equal(plainUnsplit, expected.plainUnsplit, `${label} plainUnsplit`);
    assert.equal(shaddahMutated, expected.shaddahMutated, `${label} shaddahMutated`);
    assert.equal(doubleWawTotal, expected.doubleWawTotal, `${label} doubleWawTotal`);
    assert.equal(doubleWawSplit, expected.doubleWawSplit, `${label} doubleWawSplit`);
    assert.equal(lamAmrMissed, expected.lamAmrMissed, `${label} lamAmrMissed`);
    assert.equal(wasalMissed, expected.wasalMissed, `${label} wasalMissed`);
  }
});

test('Phase 1 Waw Audit: All 31 primary oath sites are split structurally as waw_prefix with grammaticalFunction=unresolved', () => {
  for (const [surahNum, hafsAyahNum, expectedPlain] of PRIMARY_OATH_SITES_HAFS) {
    const hafsAyah = hafsCorpus[surahNum - 1].ayahs[hafsAyahNum - 1];
    assert.ok(hafsAyah, `Missing Hafs ${surahNum}:${hafsAyahNum}`);
    const hafsToken = tokenizeOriginalQuranWords(hafsAyah.textUthmani).find(
      (w) => normPlain(w) === expectedPlain
    );
    assert.ok(hafsToken, `Missing oath token ${expectedPlain} in Hafs ${surahNum}:${hafsAyahNum}`);
    const units = tokenizeStatisticalUnitsDetailed(hafsToken, WAW_PROFILE);
    assert.equal(units[0].splitKind, 'waw_prefix', `Hafs ${surahNum}:${hafsAyahNum} ${hafsToken}`);
    assert.equal(units[0].wawPrefix, true);
    assert.equal(units[0].grammaticalFunction, 'unresolved');

    // Verify corresponding Warsh ayah via numberInHafs mapping
    const warshAyah = warshCorpus[surahNum - 1].ayahs.find(
      (a) => Array.isArray((a as { numberInHafs?: number[] }).numberInHafs) &&
        (a as { numberInHafs?: number[] }).numberInHafs!.includes(hafsAyahNum)
    );
    assert.ok(warshAyah, `Missing Warsh mapping for ${surahNum}:${hafsAyahNum}`);
    const warshToken = tokenizeOriginalQuranWords(warshAyah.textUthmani).find(
      (w) => normPlain(w) === expectedPlain
    );
    assert.ok(warshToken, `Missing oath token ${expectedPlain} in Warsh ${surahNum}:${warshAyah.numberInSurah}`);
    const warshUnits = tokenizeStatisticalUnitsDetailed(warshToken, WAW_PROFILE);
    assert.equal(warshUnits[0].splitKind, 'waw_prefix', `Warsh ${surahNum}:${warshAyah.numberInSurah} ${warshToken}`);
    assert.equal(warshUnits[0].wawPrefix, true);
    assert.equal(warshUnits[0].grammaticalFunction, 'unresolved');
  }
});

test('Phase 1 Waw Audit: Mandatory prompt examples (vocalized & unvocalized, Hafs & Warsh)', () => {
  // Root-waw examples stay intact
  for (const w of ['وَلَدًۭا', 'وَلَدٌۭ', 'وَٰلِدَةٌۢ', 'وَجْهُ', 'وَجْهِكَ', 'وَعْدَهُۥٓ', 'وَعَدَ', 'ولد', 'والد', 'وجه', 'وعد']) {
    assert.deepEqual(splitWawConjunction(w), [w], `Root-waw "${w}" must stay intact`);
  }

  // وَمَا وَلَدَ (90:3) in Hafs & Warsh — Phase 2 splits وَوَالِدٍۢ losslessly
  assert.deepEqual(splitWawConjunction('وَوَالِدٍۢ'), ['وَ', 'وَالِدٍۢ']);
  assert.deepEqual(splitWawConjunction('وَمَا'), ['وَ', 'مَا']);
  assert.deepEqual(splitWawConjunction('وَلَدَ'), ['وَلَدَ']);

  // وَوَلَد (18:39, 19:77, 71:21) — fixed in Phase 2
  assert.deepEqual(splitWawConjunction('وَوَلَدًۭا'), ['وَ', 'وَلَدًۭا']);
  assert.deepEqual(splitWawConjunction('وَوَلَدًا'), ['وَ', 'وَلَدًا']);
  assert.deepEqual(splitWawConjunction('وَوَلَدُهُۥٓ'), ['وَ', 'وَلَدُهُۥٓ']);

  // وَالْوَالِدَاتُ (2:233 Hafs / 2:231 Warsh) — correctly splits وَ only
  assert.deepEqual(splitWawConjunction('وَٱلْوَٰلِدَٰتُ'), ['وَ', 'ٱلْوَٰلِدَٰتُ']);
  assert.deepEqual(splitWawConjunction('وَالْوَٰلِدَٰتُ'), ['وَ', 'الْوَٰلِدَٰتُ']);

  // وَبِٱلْحَقِّ (17:105) — vocalized & unvocalized Hafs/Warsh all split losslessly
  assert.deepEqual(splitWawConjunction('وَبِٱلْحَقِّ'), ['وَ', 'بِٱلْحَقِّ']);
  assert.deepEqual(splitWawConjunction(stripTashkeel('وَبِٱلْحَقِّ')), ['و', 'بٱلحق']);
  assert.deepEqual(splitWawConjunction('وبالحق'), ['و', 'بالحق']);

  // وَبِٱلْوَٰلِدَيْنِ (4 Hafs / 4 Warsh) — fixed in Phase 2
  assert.deepEqual(splitWawConjunction('وَبِٱلْوَٰلِدَيْنِ'), ['وَ', 'بِٱلْوَٰلِدَيْنِ']);
  assert.deepEqual(splitWawConjunction('وَبِالْوَٰلِدَيْنِ'), ['وَ', 'بِالْوَٰلِدَيْنِ']);

  // Warsh-specific cases — fixed in Phase 2
  assert.deepEqual(splitWawConjunction('وَقُولُوا۟'), ['وَ', 'قُولُوا۟']);
  assert.deepEqual(splitWawConjunction('وَقُولُواْ'), ['وَ', 'قُولُواْ']);
  assert.deepEqual(splitWawConjunction('وَامُرْ'), ['وَ', 'امُرْ']);
  assert.deepEqual(splitWawConjunction('وَانظُرِ'), ['وَ', 'انظُرِ']);
  assert.deepEqual(splitWawConjunction('وَلَٰكِنِّى'), ['وَ', 'لَٰكِنِّى']);

  // Shadda-initial waw: root-waw preserved, conjunction-waw preserves shaddah verbatim
  assert.deepEqual(splitWawConjunction('وَّلِيّٖ'), ['وَّلِيّٖ']);
  assert.deepEqual(splitWawConjunction('وَّكَانُوا۟'), ['وَّ', 'كَانُوا۟']);
  assert.deepEqual(splitWawConjunction('وَّنَصَرُوٓا۟'), ['وَّ', 'نَصَرُوٓا۟']);

  // Word-initial damma + small high waw U+06E5 (7:20 Hafs / 7:19 Warsh)
  assert.deepEqual(splitWawConjunction('وُۥرِىَ'), ['وُۥرِىَ']);
  assert.deepEqual(splitWawConjunction('وُۥرِيَ'), ['وُۥرِيَ']);
});

test('Phase 1 Waw Audit: Conservative 6-category reference partition sums exactly to total initial-Waw tokens', () => {
  const plainNonWaw = new Set<string>();
  for (const corpus of [hafsCorpus, warshCorpus]) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
          const p = normPlain(w);
          if (!p.startsWith('و') && p.length > 0) plainNonWaw.add(p);
        }
      }
    }
  }

  for (const [label, corpus, expected] of [
    [
      'Hafs',
      hafsCorpus,
      { totalInitial: 10074, engineSplitNonOath: 8452, primaryOath: 31, unsplitPlainStemCandidates: 142, rootWaw: 509, unresolvedOther: 940 },
    ],
    [
      'Warsh',
      warshCorpus,
      { totalInitial: 10070, engineSplitNonOath: 8426, primaryOath: 31, unsplitPlainStemCandidates: 145, rootWaw: 509, unresolvedOther: 959 },
    ],
  ] as const) {
    let engineSplitNonOath = 0;         // Cat 1a: Actually split by engine (excluding 31 primary oaths)
    let primaryOath = 0;                  // Cat 2: Actually split by engine & in 31 primary oath sites
    let unsplitPlainStemCandidates = 0;   // Cat 6a: NOT split by engine; stripped stem matches a non-waw plain word (previously merged into Cat 1 in Phase 1!)
    let rootWaw = 0;                      // Cat 3: Verified root-initial waw (not split by engine)
    const initialMorph = 0;               // Cat 4: واو الجماعة impossible word-initially
    const initialMaddSila = 0;            // Cat 5: Standalone madd/sila impossible word-initially
    let unresolvedOther = 0;              // Cat 6b: Remaining unverified/ambiguous words (not split by engine)

    for (const s of corpus) {
      for (const a of s.ayahs) {
        const isPrimaryOathAyah = PRIMARY_OATH_SITES_HAFS.filter(([sn, ha]) => {
          if (sn !== s.number) return false;
          if (label === 'Hafs') return ha === a.numberInSurah;
          const nh = (a as { numberInHafs?: number[] }).numberInHafs;
          return Array.isArray(nh) && nh.includes(ha);
        });

        for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
          const clean = w.replace(LEADING_CONTROL_RE, '');
          if (!clean.startsWith('و')) continue;
          const p = normPlain(clean);
          const isSplitByEngine = splitWawConjunction(w).length > 1;

          if (isPrimaryOathAyah.some(([, , expectedPlain]) => p === expectedPlain)) {
            assert.equal(isSplitByEngine, true, `${label} primary oath must be split by engine: ${s.number}:${a.numberInSurah} ${w}`);
            primaryOath++;
            continue;
          }

          if (isSplitByEngine) {
            engineSplitNonOath++;
            continue;
          }

          const m1 = getLeadingMarks(clean);
          const m2 = getSecondLetterMarks(clean);
          const isDefRootMark = m1.includes('\u0650') || m1.includes('\u064F') || m1.includes('\u0670');
          const isSecondShaddah = m2.includes('\u0651');
          const isSecondSukun = m2.includes('\u0652') || m2.includes('\u06E1');

          if (isDefRootMark || isSecondShaddah || isSecondSukun || ROOT_WAW_STEMS.has(p)) {
            rootWaw++;
            continue;
          }

          if (
            /^وبال/.test(p) ||
            /^ولكن/.test(p) ||
            /^وامر/.test(p) ||
            /^وانظر/.test(p) ||
            (p.slice(1).length >= 3 && plainNonWaw.has(p.slice(1)) && !/^و[لجعدصضطظقكهمنى]/.test(p.slice(0, 2)))
          ) {
            unsplitPlainStemCandidates++;
            continue;
          }

          unresolvedOther++;
        }
      }
    }

    assert.equal(engineSplitNonOath, expected.engineSplitNonOath, `${label} engineSplitNonOath`);
    assert.equal(primaryOath, expected.primaryOath, `${label} primaryOath`);
    assert.equal(unsplitPlainStemCandidates, expected.unsplitPlainStemCandidates, `${label} unsplitPlainStemCandidates`);
    assert.equal(rootWaw, expected.rootWaw, `${label} rootWaw`);
    assert.equal(unresolvedOther, expected.unresolvedOther, `${label} unresolvedOther`);
    assert.equal(
      engineSplitNonOath + primaryOath + unsplitPlainStemCandidates + rootWaw + initialMorph + initialMaddSila + unresolvedOther,
      expected.totalInitial,
      `${label} partition must sum to total initial-Waw tokens`
    );

    console.log(`[Phase 1 Audit ${label}]`, {
      totalInitial: expected.totalInitial,
      engineSplitTotal: engineSplitNonOath + primaryOath,
      cat1_engineSplitNonOath: engineSplitNonOath,
      cat2_primaryOath: primaryOath,
      cat3_rootWaw: rootWaw,
      cat4_initialMorphological: initialMorph,
      cat5_initialMaddSila: initialMaddSila,
      cat6a_unsplitPlainStemCandidates: unsplitPlainStemCandidates,
      cat6b_unresolvedOther: unresolvedOther,
      engineUnsplitTotal: unsplitPlainStemCandidates + rootWaw + unresolvedOther,
    });
  }
});
