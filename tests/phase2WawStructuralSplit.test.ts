import test from 'node:test';
import assert from 'node:assert/strict';
import quranCorpusData from '../src/data/quranCorpus.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import {
  BASELINE_STANDARD_PROFILE,
  QuranSurahCorpus,
  StatisticalStandardProfile,
  analyzeWawToken,
  splitWawConjunction,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnitsDetailed,
} from '../src/utils/statisticalStandardsEngine';

const hafsCorpus = quranCorpusData as QuranSurahCorpus[];
const warshCorpus = madaniCorpusData as QuranSurahCorpus[];

const WAW_PROFILE: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'phase2_waw_structural_split',
  wordRules: {
    ...BASELINE_STANDARD_PROFILE.wordRules,
    tokenizationStrategy: 'waw_conjunction',
  },
};

const STRIP_ALL_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/g;
const LEADING_CONTROL_RE = /^[\u200F\uFEFF]+/;

function stripTashkeel(s: string): string {
  return s.replace(STRIP_ALL_RE, '');
}

test('Phase 2 Waw: Lossless verbatim reconstruction across ALL 77,430 Hafs & 77,425 Warsh words (vocalized & stripped)', () => {
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    let checked = 0;
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const words = tokenizeOriginalQuranWords(a.textUthmani);
        for (const w of words) {
          checked++;
          const res = analyzeWawToken(w);
          assert.equal(
            res.segments.join(''),
            w,
            `${label} ${s.number}:${a.numberInSurah} mutated "${w}" -> ${JSON.stringify(res.segments)}`
          );
          if (res.wawPrefix) {
            assert.equal(res.segments.length, 2, `${label} split must emit 2 segments for "${w}"`);
            // Structural splitting MUST NEVER claim grammatical function without syntactic analysis
            assert.equal(res.grammaticalFunction, 'unresolved');
          } else {
            assert.deepEqual(res.segments, [w]);
          }

          const plain = stripTashkeel(w);
          const pRes = analyzeWawToken(plain);
          assert.equal(
            pRes.segments.join(''),
            plain,
            `${label} ${s.number}:${a.numberInSurah} mutated stripped "${plain}"`
          );
        }
      }
    }
    assert.equal(checked, label === 'Hafs' ? 77430 : 77425);
  }
});

test('Phase 2 Waw: Separation of structural wawPrefix from grammaticalFunction (zero waw_conjunction splitKind)', () => {
  const oathAndNonOathSamples = [
    'وَٱللَّهِ',
    'وَٱللَّهُ',
    'وَٱلشَّمْسِ',
    'وَٱلضُّحَىٰ',
    'وَٱلْفَجْرِ',
    'وَٱلَّذِينَ',
    'وَبِٱلْحَقِّ',
    'وَوَلَدًۭا',
    'وَّكَانُوا۟',
  ];

  for (const sample of oathAndNonOathSamples) {
    const units = tokenizeStatisticalUnitsDetailed(sample, WAW_PROFILE);
    assert.equal(units.length, 2, `Expected 2 units for ${sample}`);
    assert.equal(units[0].isDetachedPrefix, true);
    assert.equal(units[0].wawPrefix, true);
    assert.equal(units[0].splitKind, 'waw_prefix');
    assert.equal(units[0].grammaticalFunction, 'unresolved');
    assert.equal(units[1].isDetachedPrefix, false);
    assert.equal(units[1].splitKind, undefined);
    // Exact lossless join
    assert.equal(units[0].text + units[1].text, sample);
  }
});

test('Phase 2 Waw: Mandatory fixes in Hafs & Warsh (vocalized AND unvocalized)', () => {
  // 1. Double initial Waw (وَوَلَد، وَوَالِد، وَوَهَبْنَا، وَوَيْل، وَوُجُوه) vs single root-Waw
  const mustSplitDoubleWaw: Array<[string, [string, string]]> = [
    ['وَوَلَدًۭا', ['وَ', 'وَلَدًۭا']],
    ['وَوَلَدًا', ['وَ', 'وَلَدًا']],
    ['وَوَلَدُهُۥٓ', ['وَ', 'وَلَدُهُۥٓ']],
    ['وَوَالِدٍۢ', ['وَ', 'وَالِدٍۢ']],
    ['وَوَالِدٖ', ['وَ', 'وَالِدٖ']],
    ['وَوَهَبْنَا', ['وَ', 'وَهَبْنَا']],
    ['وَوَيْلٌۭ', ['وَ', 'وَيْلٌۭ']],
    ['وَوَيْلٞ', ['وَ', 'وَيْلٞ']],
    ['وَوُجُوهٌۭ', ['وَ', 'وُجُوهٌۭ']],
    ['وَوُجُوهٞ', ['وَ', 'وُجُوهٞ']],
    // Unvocalized
    ['وولد', ['و', 'ولد']],
    ['ووالد', ['و', 'والد']],
    ['ووهبنا', ['و', 'وهبنا']],
    ['وويل', ['و', 'ويل']],
    ['ووجوه', ['و', 'وجوه']],
  ];
  for (const [input, expected] of mustSplitDoubleWaw) {
    assert.deepEqual(splitWawConjunction(input), expected, `Double-waw "${input}"`);
  }

  // Root-waw single forms MUST stay intact (vocalized AND unvocalized)
  const mustKeepRoot: string[] = [
    'وَلَدًۭا', 'وَلَدٌۭ', 'وَلَدَ', 'وَٰلِدَةٌۢ', 'وَٰلِدَةُۢ',
    'وَجْهُ', 'وَجْهِكَ', 'وَعْدَهُۥٓ', 'وَعَدَ', 'وِجْهَةٌ', 'وُجُوهَكُمْ',
    'وَٰعَدْنَا', 'وُۥرِىَ', 'وُۥرِيَ', 'وَّلِيّٖ', 'وَّرَآئِكُمْۖ',
    'وَلَّوْا۟', 'وَدُّوا۟', 'وَصَّىٰكُم', 'وَجَّهْتُ',
    'ولد', 'والد', 'وجه', 'وعد',
  ];
  for (const word of mustKeepRoot) {
    const res = analyzeWawToken(word);
    assert.equal(res.wawPrefix, false, `Root-waw "${word}" must NOT be split`);
    assert.deepEqual(res.segments, [word]);
  }

  // 2. Shaddah on initial Waw preserved verbatim + missed assimilated conjunctions recovered
  const shaddahCases: Array<[string, [string, string]]> = [
    ['وَّكَانُوا۟', ['وَّ', 'كَانُوا۟']],
    ['وَّكَانُواْ', ['وَّ', 'كَانُواْ']],
    ['وَّنَصَرُوٓا۟', ['وَّ', 'نَصَرُوٓا۟']],
    ['وَّنَصَرُوٓاْ', ['وَّ', 'نَصَرُوٓاْ']],
    ['وَّنَذَرُ', ['وَّ', 'نَذَرُ']],
    ['وَّلَاتَ', ['وَّ', 'لَاتَ']],
    ['وَّزَنُوهُمْ', ['وَّ', 'زَنُوهُمْ']],
    ['وَّإِن', ['وَّ', 'إِن']],
    ['وَّٱلَّذِينَ', ['وَّ', 'ٱلَّذِينَ']],
    ['وَّالذِينَ', ['وَّ', 'الذِينَ']],
  ];
  for (const [input, expected] of shaddahCases) {
    assert.deepEqual(splitWawConjunction(input), expected, `Shaddah waw "${input}"`);
    assert.equal(splitWawConjunction(input).join(''), input);
  }

  // 3. و + [بك] + [اٱ]ل... including وَبِالْوَالِدَيْنِ & unvocalized Hafs وبٱلحق
  const prepDefCases: Array<[string, [string, string]]> = [
    ['وَبِٱلْوَٰلِدَيْنِ', ['وَ', 'بِٱلْوَٰلِدَيْنِ']],
    ['وَبِالْوَٰلِدَيْنِ', ['وَ', 'بِالْوَٰلِدَيْنِ']],
    ['وبالوالدين', ['و', 'بالوالدين']],
    ['وَبِٱلْحَقِّ', ['وَ', 'بِٱلْحَقِّ']],
    ['وَبِالْحَقِّ', ['وَ', 'بِالْحَقِّ']],
    ['وبٱلحق', ['و', 'بٱلحق']],
    ['وبالحق', ['و', 'بالحق']],
    ['وكالذين', ['و', 'كالذين']],
  ];
  for (const [input, expected] of prepDefCases) {
    assert.deepEqual(splitWawConjunction(input), expected, `Prep+def "${input}"`);
  }

  // 4. Lam al-amr & elided-wasl imperative وَسْـَٔل...
  const lamAndAskCases: Array<[string, [string, string]]> = [
    ['وَلْيَكْتُب', ['وَ', 'لْيَكْتُب']],
    ['وَلْيَتَّقِ', ['وَ', 'لْيَتَّقِ']],
    ['وَلْتَنظُرْ', ['وَ', 'لْتَنظُرْ']],
    ['وَلْنَحْمِلْ', ['وَ', 'لْنَحْمِلْ']],
    ['وَسْـَٔلُوا۟', ['وَ', 'سْـَٔلُوا۟']],
    ['وَسْـَٔلِ', ['وَ', 'سْـَٔلِ']],
    ['وَسْـَٔلْ', ['وَ', 'سْـَٔلْ']],
    ['وَسْــَٔلِ', ['وَ', 'سْــَٔلِ']],
    ['وَسْــَٔلْ', ['وَ', 'سْــَٔلْ']],
  ];
  for (const [input, expected] of lamAndAskCases) {
    assert.deepEqual(splitWawConjunction(input), expected, `Lam/Ask "${input}"`);
  }

  // 5. Warsh-specific cases & closed-class omissions
  const warshCases: Array<[string, [string, string]]> = [
    ['وَقُولُوا۟', ['وَ', 'قُولُوا۟']],
    ['وَقُولُواْ', ['وَ', 'قُولُواْ']],
    ['وَامُرْ', ['وَ', 'امُرْ']],
    ['وَامُرَ', ['وَ', 'امُرَ']],
    ['وَانظُرِ', ['وَ', 'انظُرِ']],
    ['وَانظُرْنَا', ['وَ', 'انظُرْنَا']],
    ['وَانظُرُواْ', ['وَ', 'انظُرُواْ']],
    ['وَاتُواْ', ['وَ', 'اتُواْ']],
    ['وَاتُونِے', ['وَ', 'اتُونِے']],
    ['وَاتَمِرُواْ', ['وَ', 'اتَمِرُواْ']],
    ['وَلَٰكِنِّى', ['وَ', 'لَٰكِنِّى']],
    ['وَلَٰكِنِّے', ['وَ', 'لَٰكِنِّے']],
    ['وَلَٰكِنِّيَ', ['وَ', 'لَٰكِنِّيَ']],
    ['وَعَدْواًۖ', ['وَ', 'عَدْواًۖ']],
    ['وَعَدُوَّكُمُۥٓ', ['وَ', 'عَدُوَّكُمُۥٓ']],
    // Unvocalized closed-class without requiring fatha
    ['ولكن', ['و', 'لكن']],
    ['ولكني', ['و', 'لكني']],
    ['ولكنى', ['و', 'لكنى']],
    ['والذين', ['و', 'الذين']],
    ['والوالدات', ['و', 'الوالدات']],
  ];
  for (const [input, expected] of warshCases) {
    assert.deepEqual(splitWawConjunction(input), expected, `Warsh/unvoc "${input}"`);
  }
});

test('Phase 2 Waw: Exact full-corpus counts & zero regressions on Hafs and Warsh', () => {
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    let initialWaw = 0;
    let vocSplit = 0;
    let vocUnsplit = 0;
    let plainSplit = 0;
    let doubleWawTotal = 0;
    let doubleWawSplit = 0;
    let lamAmrMissed = 0;
    let wasalMissed = 0;
    let shaddahMutated = 0;

    for (const s of corpus) {
      for (const a of s.ayahs) {
        for (const w of tokenizeOriginalQuranWords(a.textUthmani)) {
          const clean = w.replace(LEADING_CONTROL_RE, '');
          if (!clean.startsWith('و')) continue;
          initialWaw++;
          const res = analyzeWawToken(w);
          const p = stripTashkeel(clean).replace(/ٱ/g, 'ا').replace(/[ےى]/g, 'ي');
          if (res.wawPrefix) {
            vocSplit++;
            if (res.segments.join('') !== w) shaddahMutated++;
          } else {
            vocUnsplit++;
            if (/^وَلْ[يتن]/.test(clean)) lamAmrMissed++;
            if (/^وَس[\u0652\u06E1]/.test(clean)) wasalMissed++;
          }
          if (p.startsWith('وو')) {
            doubleWawTotal++;
            if (res.wawPrefix) doubleWawSplit++;
          }
          if (analyzeWawToken(stripTashkeel(w)).wawPrefix) plainSplit++;
        }
      }
    }

    assert.equal(shaddahMutated, 0, `${label} must have zero mutated splits`);
    assert.equal(doubleWawSplit, doubleWawTotal, `${label} must split 100% of double-waw words`);
    assert.equal(lamAmrMissed, 0, `${label} must split 100% of lam al-amr words`);
    assert.equal(wasalMissed, 0, `${label} must split 100% of elided-wasl وَسْـَٔل words`);
    assert.equal(vocSplit + vocUnsplit, initialWaw);

    console.log(`[Phase 2 Verified ${label}]`, {
      initialWaw,
      vocSplit,
      vocUnsplit,
      plainSplit,
      doubleWawTotal,
      doubleWawSplit,
    });
  }
});
