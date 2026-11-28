import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';

import { cleanQuranicWord, toCanonicalLexicalLemma, isSameLexicalLemma } from '../src/utils/arabic';
import {
  tokenizeSurahCorpus,
  findMatchingAyahsForWord,
  DEFAULT_LEXICAL_OPTIONS,
  stripWordPrefixes,
  normalizeOrthography,
  isWordExcluded,
  computeHDD,
  computeMTLD,
  computeLexicalEntropyAndHapax,
} from '../src/utils/lexicalFilters';
import {
  analyzeSurahLexiconAdvanced,
  computeGlobalQuranLexicon,
  clearLexicalMetricsCache,
  isArabicFunctionWord,
} from '../src/utils/lexicalMetrics';
import { clearClientLexicalCaches } from '../src/hooks/useLexicalWorker';
import { SAHABA_CLUSTERS } from '../src/data/sahabaClusters';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import {
  LEXICAL_NORMALIZATION_EXAMPLES,
  LEXICAL_NORMALIZATION_LEVELS,
} from '../src/utils/lexicalNormalizationMeta';
import { QuranSurahCorpus } from '../src/types';

describe('L5 Canonical Lexical Lemma — Collision Fixes, Double-Clean Idempotency & Full Corpus Audit', () => {
  const kufiCorpus = quranCorpusKufiRaw as unknown as QuranSurahCorpus[];
  const madaniCorpus = quranCorpusMadaniRaw as unknown as QuranSurahCorpus[];

  test('1. Prevents merging أَنْ/أَنَّ with إِنْ/إِنَّ in L5', () => {
    for (const w of ['إِنْ', 'إِنَّ', 'وَإِنْ', 'وَإِنَّ', 'فَإِنْ', 'فَإِنَّ', 'إن', 'وإن', 'فإن']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'إن', `Expected "${w}" -> "إن"`);
    }
    for (const w of ['أَنْ', 'أَنَّ', 'وَأَنْ', 'وَأَنَّ', 'فَأَنَّ', 'أن', 'وأن', 'فأن']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'أن', `Expected "${w}" -> "أن"`);
      assert.notStrictEqual(toCanonicalLexicalLemma(w), 'إن', `"${w}" must not merge into "إن"`);
    }
    assert.strictEqual(isSameLexicalLemma('أَنْ', 'إِنْ'), false);
    assert.strictEqual(isSameLexicalLemma('أَنَّ', 'إِنَّ'), false);
    assert.strictEqual(isSameLexicalLemma('وَأَنَّ', 'وَإِنَّ'), false);

    // Warsh plain-alef vocalized variants (اِنْ/اِنَّ/ا۪ن vs اَنْ/اَنَّ/اَ۬نْ)
    assert.strictEqual(toCanonicalLexicalLemma('اِنْ'), 'إن');
    assert.strictEqual(toCanonicalLexicalLemma('اِنَّ'), 'إن');
    assert.strictEqual(toCanonicalLexicalLemma('ا۪ن'), 'إن');
    assert.strictEqual(toCanonicalLexicalLemma('اِ۪نَّ'), 'إن');
    assert.strictEqual(toCanonicalLexicalLemma('اَنْ'), 'أن');
    assert.strictEqual(toCanonicalLexicalLemma('اَنَّ'), 'أن');
    assert.strictEqual(toCanonicalLexicalLemma('اَ۬نْ'), 'أن');
  });

  test('2. Prevents converting فَانٍ (55:26/55:24) and ءَانٍ (55:44/55:43) into إن', () => {
    // Hafs 55:26 فَانٍۢ and 55:44 ءَانٍۢ
    const rahmanHafs = kufiCorpus.find(s => s.number === 55)!;
    const rahmanHafsL5 = tokenizeSurahCorpus(rahmanHafs, 'L5');
    assert.ok(rahmanHafsL5.includes('فان'), 'Hafs Surah 55 L5 must retain "فان"');
    assert.ok(rahmanHafsL5.includes('ان'), 'Hafs Surah 55 L5 must retain "ان" (from ءَانٍۢ)');
    assert.strictEqual(toCanonicalLexicalLemma('فَانٍۢ'), 'فان');
    assert.strictEqual(toCanonicalLexicalLemma('فان'), 'فان');
    assert.strictEqual(toCanonicalLexicalLemma('ءَانٍۢ'), 'ان');
    assert.strictEqual(toCanonicalLexicalLemma('ان'), 'ان');
    assert.strictEqual(isSameLexicalLemma('فَانٍۢ', 'إِنْ'), false);
    assert.strictEqual(isSameLexicalLemma('ءَانٍۢ', 'إِنْ'), false);

    // Warsh 55:24 فَانٖ and 55:43 اٰنٖۖ
    const rahmanWarsh = madaniCorpus.find(s => s.number === 55)!;
    const rahmanWarshL5 = tokenizeSurahCorpus(rahmanWarsh, 'L5');
    assert.ok(rahmanWarshL5.includes('فان'), 'Warsh Surah 55 L5 must retain "فان"');
    assert.strictEqual(toCanonicalLexicalLemma('فَانٖ'), 'فان');
    assert.strictEqual(toCanonicalLexicalLemma('اٰنٖۖ'), 'اان');
  });

  test('3. Prevents converting verbs وَهَمَّ (12:24) and هَمَّ (5:11/5:12) into pronoun هم while unifying وَهُمْ/فَهُمْ/هُمْ', () => {
    assert.strictEqual(toCanonicalLexicalLemma('وَهَمَّ', { inputStage: 'raw' }), 'وهم');
    assert.notStrictEqual(toCanonicalLexicalLemma('وَهَمَّ', { inputStage: 'raw' }), 'هم');
    assert.strictEqual(toCanonicalLexicalLemma('وهم', { inputStage: 'l5' }), 'وهم');

    assert.strictEqual(toCanonicalLexicalLemma('هَمَّ', { inputStage: 'raw' }), 'هَمَّ');
    assert.notStrictEqual(toCanonicalLexicalLemma('هَمَّ', { inputStage: 'raw' }), 'هم');

    assert.strictEqual(toCanonicalLexicalLemma('هُمْ'), 'هم');
    assert.strictEqual(toCanonicalLexicalLemma('وَهُمْ'), 'هم');
    assert.strictEqual(toCanonicalLexicalLemma('فَهُمْ'), 'هم');

    // Surah 12 (Yusuf, 12:24) and Surah 5 (Al-Ma'idah, 5:11/5:12) in both Hafs and Warsh
    clearLexicalMetricsCache();
    for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
      const yusuf = corpus.find(s => s.number === 12)!;
      const l5Tokens = tokenizeSurahCorpus(yusuf, 'L5');
      assert.ok(l5Tokens.includes('وهم'), `${label} Surah 12 L5 must keep "وهم" from وَهَمَّ separate from pronoun "هم"`);

      const adv = analyzeSurahLexiconAdvanced(yusuf, false, true, label.toLowerCase());
      assert.strictEqual(adv.rawWordCounts?.['وهم'], 1, `${label} Surah 12 L5 rawWordCounts["وهم"] must be 1`);

      const maidah = corpus.find(s => s.number === 5)!;
      const maidahL5 = tokenizeSurahCorpus(maidah, 'L5');
      assert.ok(maidahL5.includes('هَمَّ'), `${label} Surah 5 L5 must keep vocalized verb "هَمَّ" separate from pronoun "هم"`);
      const advMaidah = analyzeSurahLexiconAdvanced(maidah, false, true, label.toLowerCase());
      assert.strictEqual(advMaidah.rawWordCounts?.['هَمَّ'], 1, `${label} Surah 5 L5 rawWordCounts["هَمَّ"] must be 1`);
    }
  });

  test('4. Prevents merging وَإِذًا, فَإِذًا, إِذًا with conditional إِذَا (Hafs & Warsh)', () => {
    // Conditional إِذَا
    for (const w of ['إِذَا', 'وَإِذَا', 'فَإِذَا', 'إِذَآ', 'وَإِذَآ', 'فَإِذَآ']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'إذا', `Conditional "${w}" -> "إذا"`);
    }
    // Tanween particle إِذًا / وَإِذًا / فَإِذًا (Hafs & Warsh)
    for (const w of ['إِذًا', 'إِذًۭا', 'وَإِذًۭا', 'فَإِذًۭا', 'إِذاٗ', 'وَإِذاٗ', 'فَإِذاٗ', 'اِذاٗ', 'إِذاً']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'إذن', `Particle "${w}" -> "إذن"`);
      assert.notStrictEqual(toCanonicalLexicalLemma(w), 'إذا', `Particle "${w}" must not merge into "إذا"`);
    }
    // Warsh interrogative أَ۟ذَا (13:5) and اَ۟ذَا (37:16) must not merge into conditional إذا
    assert.strictEqual(toCanonicalLexicalLemma('أَ۟ذَا'), 'أذا');
    assert.strictEqual(toCanonicalLexicalLemma('اَ۟ذَا'), 'اذا');

    // Surah An-Nisa (4:53 فَإِذًۭا, 4:67 وَإِذًۭا) in Hafs & Warsh
    const nisaHafsL5 = tokenizeSurahCorpus(kufiCorpus.find(s => s.number === 4)!, 'L5');
    assert.ok(nisaHafsL5.includes('إذن'), 'Hafs Surah 4 L5 must classify فَإِذًۭا/وَإِذًۭا under "إذن"');
    const nisaWarshL5 = tokenizeSurahCorpus(madaniCorpus.find(s => s.number === 4)!, 'L5');
    assert.ok(nisaWarshL5.includes('إذن'), 'Warsh Surah 4 L5 must classify فَإِذاٗ/وَإِذاٗ under "إذن"');
  });

  test('5. Preserves original hamza in جزءاً, سوءاً, ردءاً and Warsh رءا forms (no double-clean loss)', () => {
    const hafsHamzaCases: Array<[string, string]> = [
      ['جُزْءًۭا', 'جزءا'],
      ['سُوٓءًۭا', 'سوءا'],
      ['سُوٓءًۢا', 'سوءا'],
      ['رِدْءًۭا', 'ردءا'],
    ];
    for (const [raw, expected] of hafsHamzaCases) {
      const l3 = cleanQuranicWord(raw);
      assert.strictEqual(l3, expected, `L3 baseline for ${raw}`);
      assert.strictEqual(toCanonicalLexicalLemma(raw), expected, `L5(raw) must preserve hamza for ${raw}`);
      assert.strictEqual(toCanonicalLexicalLemma(l3), expected, `L5(L3) must not double-clean hamza for ${raw}`);
      assert.strictEqual(
        toCanonicalLexicalLemma(toCanonicalLexicalLemma(raw)),
        expected,
        `L5 must be idempotent for ${raw}`
      );
    }

    const warshRaaCases: Array<[string, string]> = [
      ['ر۪ء۪ا', 'رءا'],
      ['ر۪ء۪آ', 'رءا'],
      ['رّ۪ء۪ا', 'رءا'],
      ['ر۪ء۪اكَ', 'رءاك'],
      ['ر۪ء۪اهَا', 'رءاها'],
      ['ر۪ء۪اهُ', 'رءاه'],
      ['فَر۪ء۪اهُ', 'فرءاه'],
      ['رّ۪ء۪اهُ', 'رءاه'],
    ];
    for (const [raw, expected] of warshRaaCases) {
      const l3 = cleanQuranicWord(raw);
      assert.strictEqual(l3, expected, `Warsh L3 baseline for ${raw}`);
      assert.strictEqual(toCanonicalLexicalLemma(raw), expected, `Warsh L5(raw) must preserve hamza for ${raw}`);
      assert.strictEqual(toCanonicalLexicalLemma(l3), expected, `Warsh L5(L3) must not double-clean hamza for ${raw}`);
      assert.strictEqual(
        toCanonicalLexicalLemma(toCanonicalLexicalLemma(raw)),
        expected,
        `Warsh L5 must be idempotent for ${raw}`
      );
    }

    // Verify in full-surah Warsh L5 tokenization (Surahs 6, 11, 27, 35, 96)
    const anamWarshL5 = tokenizeSurahCorpus(madaniCorpus.find(s => s.number === 6)!, 'L5');
    assert.ok(anamWarshL5.includes('رءا'), 'Warsh Surah 6 L5 must preserve رءا from ر۪ء۪ا (6:77)');

    const hudWarshL5 = tokenizeSurahCorpus(madaniCorpus.find(s => s.number === 11)!, 'L5');
    assert.ok(hudWarshL5.includes('رءا'));
    assert.ok(!hudWarshL5.includes('را'));

    const namlWarshL5 = tokenizeSurahCorpus(madaniCorpus.find(s => s.number === 27)!, 'L5');
    assert.ok(namlWarshL5.includes('رءاها'));
    assert.ok(namlWarshL5.includes('رءاه'));
    assert.ok(!namlWarshL5.includes('راها'));
    assert.ok(!namlWarshL5.includes('راه'));

    const fatirWarshL5 = tokenizeSurahCorpus(madaniCorpus.find(s => s.number === 35)!, 'L5');
    assert.ok(fatirWarshL5.includes('فرءاه'));
    assert.ok(!fatirWarshL5.includes('فراه'));
  });

  test('6. Preserves intentional L5 unifications (Allah, relatives, demonstratives, pronouns, particles) and leaves L3 untouched', () => {
    // L3 untouched check
    assert.strictEqual(cleanQuranicWord('وَٱللَّهِ'), 'والله');
    assert.strictEqual(cleanQuranicWord('وَلِلَّهِ'), 'ولله');
    assert.strictEqual(cleanQuranicWord('وَإِذًۭا'), 'وإذا');

    // Intentional L5 unifications remain active
    for (const w of ['ٱللَّهُ', 'وَٱللَّهِ', 'بِٱللَّهِ', 'لِلَّهِ', 'وَلِلَّهِ', 'فَلِلَّهِ', 'فَٱللَّهُ', 'تَٱللَّهِ', 'وَتَٱللَّهِ', 'أَبِٱللَّهِ']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'الله');
    }
    assert.strictEqual(toCanonicalLexicalLemma('ٱللَّهُمَّ'), 'اللهم');
    for (const w of ['ٱلَّذِينَ', 'وَٱلَّذِينَ', 'فَٱلَّذِينَ', 'لِلَّذِينَ', 'وَلِلَّذِينَ']) {
      assert.strictEqual(toCanonicalLexicalLemma(w), 'الذين');
    }
    assert.strictEqual(toCanonicalLexicalLemma('ٱلَّذِى'), 'الذي');
    assert.strictEqual(toCanonicalLexicalLemma('وَٱلَّذِى'), 'الذي');
    assert.strictEqual(toCanonicalLexicalLemma('لِلَّذِى'), 'الذي');
    assert.strictEqual(toCanonicalLexicalLemma('ٱلَّتِى'), 'التي');
    assert.strictEqual(toCanonicalLexicalLemma('وَٱلَّتِى'), 'التي');
    assert.strictEqual(toCanonicalLexicalLemma('ذَٰلِكَ'), 'ذلك');
    assert.strictEqual(toCanonicalLexicalLemma('هَٰذَا'), 'هذا');
    assert.strictEqual(toCanonicalLexicalLemma('هؤلاء'), 'هؤلاء');
    assert.strictEqual(toCanonicalLexicalLemma('وهؤلاء'), 'هؤلاء');
    assert.strictEqual(toCanonicalLexicalLemma('فهؤلاء'), 'هؤلاء');
    assert.strictEqual(toCanonicalLexicalLemma('هَٰٓؤُلَآءِ'), cleanQuranicWord('هَٰٓؤُلَآءِ'));
    assert.strictEqual(toCanonicalLexicalLemma('هُوَ'), 'هو');
    assert.strictEqual(toCanonicalLexicalLemma('وَهُوَ'), 'هو');
    assert.strictEqual(toCanonicalLexicalLemma('فَهُوَ'), 'هو');
    assert.strictEqual(toCanonicalLexicalLemma('هِىَ'), 'هي');
    assert.strictEqual(toCanonicalLexicalLemma('وَهِىَ'), 'هي');
    assert.strictEqual(toCanonicalLexicalLemma('نَحْنُ'), 'نحن');
    assert.strictEqual(toCanonicalLexicalLemma('وَنَحْنُ'), 'نحن');
    assert.strictEqual(toCanonicalLexicalLemma('لَا'), 'لا');
    assert.strictEqual(toCanonicalLexicalLemma('وَلَا'), 'لا');
    assert.strictEqual(toCanonicalLexicalLemma('فَلَا'), 'لا');
    assert.strictEqual(toCanonicalLexicalLemma('مَا'), 'ما');
    assert.strictEqual(toCanonicalLexicalLemma('وَمَا'), 'ما');
    assert.strictEqual(toCanonicalLexicalLemma('فَمَا'), 'ما');
    assert.strictEqual(toCanonicalLexicalLemma('إِذْ'), 'إذ');
    assert.strictEqual(toCanonicalLexicalLemma('وَإِذْ'), 'إذ');
    assert.strictEqual(toCanonicalLexicalLemma('فَإِذْ'), 'إذ');
    assert.strictEqual(toCanonicalLexicalLemma('ثُمَّ'), 'ثم');
  });

  test('7. Comprehensive audit across all 114 surahs of Hafs and Warsh confirms zero unexpected drifts or forbidden collisions', () => {
    const allowedMergedGroups = new Set([
      'الله', 'اللهم',
      'الذين', 'الذي', 'التي',
      'ذلك', 'هذا', 'هؤلاء', 'أولئك',
      'هو', 'هي', 'هم', 'نحن',
      'لا', 'ما', 'إن', 'أن', 'إذا', 'إذن', 'إذ', 'ثم'
    ]);

    for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
      const mergedBuckets = new Map<string, Set<string>>();
      const rawBuckets = new Map<string, Set<string>>();

      for (const surah of corpus) {
        for (const ayah of surah.ayahs) {
          const rawTokens = (ayah.textUthmani || ayah.textSimple || '').trim().split(/\s+/).filter(Boolean);
          for (const raw of rawTokens) {
            const l3 = cleanQuranicWord(raw);
            if (!l3) continue;

            const l5FromRaw = toCanonicalLexicalLemma(raw);
            const l5FromL3 = toCanonicalLexicalLemma(l3);

            // 1. No character loss when re-running toCanonicalLexicalLemma on L3 for any non-disambiguated word
            if (l5FromRaw !== l5FromL3) {
              assert.ok(
                ['وهم', 'هَمَّ', 'هم', 'ان', 'إن', 'أن', 'إذن', 'إذا', 'إذ', 'اذ'].includes(l5FromRaw),
                `${label} [${surah.number}] unexpected raw vs L3 drift for "${raw}": L3="${l3}", L5(raw)="${l5FromRaw}", L5(L3)="${l5FromL3}"`
              );
            }

            // 2. Idempotency for every token except vocalized وَهَمَّ -> وهم (unvocalized وهم maps to هم unless inputStage='l5')
            const l5Twice = toCanonicalLexicalLemma(l5FromRaw);
            if (l5FromRaw !== l5Twice) {
              assert.strictEqual(l5FromRaw, 'وهم', `${label} unexpected idempotency drift for "${raw}" -> "${l5FromRaw}" -> "${l5Twice}"`);
            }
            assert.strictEqual(
              toCanonicalLexicalLemma(l5FromRaw, { inputStage: 'l5' }),
              l5FromRaw,
              `${label} inputStage:'l5' must never mutate L5 key "${l5FromRaw}"`
            );

            // 3. No hamza loss between L3 and L5
            if (l3.includes('ء') && !allowedMergedGroups.has(l5FromRaw)) {
              assert.ok(
                l5FromRaw.includes('ء'),
                `${label} L5 lost hamza present in L3 for "${raw}": L3="${l3}" -> L5="${l5FromRaw}"`
              );
            }

            if (!mergedBuckets.has(l5FromRaw)) mergedBuckets.set(l5FromRaw, new Set());
            mergedBuckets.get(l5FromRaw)!.add(l3);

            if (!rawBuckets.has(l5FromRaw)) rawBuckets.set(l5FromRaw, new Set());
            rawBuckets.get(l5FromRaw)!.add(raw.replace(/[\u06D6-\u06ED]/g, ''));
          }
        }
      }

      // 4. Every lemma bucket merging >1 L3 surface type must be an explicitly allowed closed-class lemma
      for (const [lemma, surfaceForms] of mergedBuckets.entries()) {
        if (surfaceForms.size > 1) {
          assert.ok(
            allowedMergedGroups.has(lemma),
            `${label} unexpected multi-form merge under "${lemma}": [${[...surfaceForms].join(', ')}]`
          );
        }
      }

      // 5. Forbidden pairs must never share a lemma bucket
      assert.ok(!mergedBuckets.get('إن')?.has('أن'));
      assert.ok(!mergedBuckets.get('إن')?.has('وأن'));
      assert.ok(!mergedBuckets.get('إن')?.has('فأن'));
      assert.ok(!mergedBuckets.get('إن')?.has('فان'));
      assert.ok(!rawBuckets.get('هم')?.has('وَهَمَّ'));
      assert.ok(!rawBuckets.get('هم')?.has('هَمَّ'));
      assert.ok(rawBuckets.get('وهم')?.has('وَهَمَّ'));
      assert.ok(rawBuckets.get('هَمَّ')?.has('هَمَّ'));
      assert.ok(!rawBuckets.get('إذا')?.has('إِذًا'));
      assert.ok(!rawBuckets.get('إذا')?.has('وَإِذًا'));
      assert.ok(!rawBuckets.get('إذا')?.has('فَإِذًا'));
      assert.ok(!mergedBuckets.get('إذا')?.has('أذا'));
    }
  });

  test('8. L5 contract & stopword exclusion: keeps وَهَمَّ and هَمَّ while keeping تالله excluded across L3 & L5', () => {
    clearLexicalMetricsCache();

    // Direct function contract checks
    assert.strictEqual(isArabicFunctionWord('وهم', { inputStage: 'l5' }), false);
    assert.strictEqual(isArabicFunctionWord('هَمَّ', { inputStage: 'l5' }), false);
    assert.strictEqual(isArabicFunctionWord('وَهَمَّ', { inputStage: 'raw' }), false);
    assert.strictEqual(isArabicFunctionWord('هَمَّ', { inputStage: 'raw' }), false);
    assert.strictEqual(isArabicFunctionWord('وَهُمْ', { inputStage: 'raw' }), true);
    assert.strictEqual(isArabicFunctionWord('هم', { inputStage: 'l5' }), true);
    assert.strictEqual(isArabicFunctionWord('الله', { inputStage: 'l5', surfaceL3: 'تالله' }), true);
    assert.strictEqual(isArabicFunctionWord('الله', { inputStage: 'l5', surfaceL3: 'والله' }), false);

    for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
      const yusuf = corpus.find(s => s.number === 12)!;
      const maidah = corpus.find(s => s.number === 5)!;

      // وَهَمَّ must NOT be dropped when excludeStopwords=true in either L5 or L3 mode
      const yusufL5NoStop = analyzeSurahLexiconAdvanced(yusuf, true, true, label);
      const yusufL3NoStop = analyzeSurahLexiconAdvanced(yusuf, true, false, label);
      assert.strictEqual(yusufL5NoStop.rawWordCounts?.['وهم'], 1, `${label} 12:24 وَهَمَّ must remain under excludeStopwords+L5`);
      assert.strictEqual(
        yusufL3NoStop.rawWordCounts?.['وهم'],
        tokenizeSurahCorpus(yusuf, 'L3').filter(w => w === 'وهم').length,
        `${label} L3 'وهم' must keep all L3 surface tokens (وَهَمَّ + وَهُمْ) under excludeStopwords+L3 without L5 leakage`
      );

      // هَمَّ (5:11 / 5:12) must NOT be dropped under excludeStopwords+L5
      const maidahL5NoStop = analyzeSurahLexiconAdvanced(maidah, true, true, label);
      assert.strictEqual(maidahL5NoStop.rawWordCounts?.['هَمَّ'], 1, `${label} 5:11/12 هَمَّ must remain under excludeStopwords+L5`);

      // تالله in Surahs 12 (4x), 16 (2x), 26 (1x), 37 (1x) must stay excluded in BOTH L3 and L5 (never re-introduced under الله)
      for (const sNum of [12, 16, 26, 37]) {
        const surah = corpus.find(s => s.number === sNum)!;
        const allL5 = analyzeSurahLexiconAdvanced(surah, false, true, label);
        const noStopL5 = analyzeSurahLexiconAdvanced(surah, true, true, label);
        const noStopL3 = analyzeSurahLexiconAdvanced(surah, true, false, label);

        const taaAllahCount = tokenizeSurahCorpus(surah, 'L3').filter(w => w === 'تالله').length;
        assert.ok(taaAllahCount > 0);
        const expectedNonTaaAllah = (allL5.rawWordCounts?.['الله'] || 0) - taaAllahCount;
        assert.strictEqual(
          noStopL5.rawWordCounts?.['الله'] || 0,
          expectedNonTaaAllah,
          `${label} Surah ${sNum}: تالله must not be re-introduced under الله when excludeStopwords=true`
        );
        // Both L3 and L5 exclude تالله; L3 preserves prefixed forms like ولا/وما/فإن while L5 unifies & excludes them
        assert.strictEqual(
          noStopL3.rawWordCounts?.['تالله'] || 0,
          0,
          `${label} Surah ${sNum}: تالله must remain excluded in L3`
        );
        assert.ok(
          noStopL3.totalTokens > noStopL5.totalTokens,
          `${label} Surah ${sNum}: L3 (${noStopL3.totalTokens}) must preserve prefixed non-standalone tokens vs L5 (${noStopL5.totalTokens})`
        );
      }
    }
  });

  test('9. Verse matching (findMatchingAyahsForWord): matches وَهَمَّ (12:24), هَمَّ (5:11/12), and إذن accurately in L5 without false matches', () => {
    for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
      const yusuf = corpus.find(s => s.number === 12)!;
      const maidah = corpus.find(s => s.number === 5)!;
      const nisa = corpus.find(s => s.number === 4)!;

      // 1. وَهَمَّ / L5 key 'وهم' in Yusuf -> strictly 12:24 (1 occurrence, NOT 9!)
      for (const query of ['وَهَمَّ', 'وهم']) {
        const res = findMatchingAyahsForWord(yusuf.ayahs, query, undefined, undefined, 'L5');
        assert.strictEqual(res.totalOccurrences, 1, `${label} L5 query "${query}" in Yusuf must match exactly 1 occurrence`);
        assert.deepStrictEqual(
          res.matchingAyahs.map(m => m.ayah.numberInSurah),
          [24],
          `${label} L5 query "${query}" in Yusuf must match only Ayah 24`
        );
      }

      // 2. Pronoun 'هم' in Yusuf L5 must NOT match 12:24 وَهَمَّ
      const hemYusuf = findMatchingAyahsForWord(yusuf.ayahs, 'هم', undefined, undefined, 'L5');
      assert.strictEqual(hemYusuf.totalOccurrences, 8);
      assert.ok(!hemYusuf.matchingAyahs.some(m => m.ayah.numberInSurah === 24));

      // 3. Verb 'هَمَّ' in Al-Ma'idah L5 -> strictly 5:11 (Hafs) / 5:12 (Warsh)
      const expectedMaidahAyah = label === 'Hafs' ? 11 : 12;
      const hamMaidah = findMatchingAyahsForWord(maidah.ayahs, 'هَمَّ', undefined, undefined, 'L5');
      assert.strictEqual(hamMaidah.totalOccurrences, 1);
      assert.deepStrictEqual(hamMaidah.matchingAyahs.map(m => m.ayah.numberInSurah), [expectedMaidahAyah]);

      // 4. 'إذن' in An-Nisa L5 -> exact tanween-fath occurrences, NEVER conditional فَإِذَا (4:103 / 4:102)
      const idhanNisa = findMatchingAyahsForWord(nisa.ayahs, 'إذن', undefined, undefined, 'L5');
      const expectedIdhanCount = tokenizeSurahCorpus(nisa, 'L5').filter(w => w === 'إذن').length;
      assert.strictEqual(idhanNisa.totalOccurrences, expectedIdhanCount);
      assert.ok(expectedIdhanCount >= 2);
      assert.ok(idhanNisa.matchingAyahs.length >= 2);
      // Conditional 'إذا' must exclude the 'إذن' ayahs
      const idhaNisa = findMatchingAyahsForWord(nisa.ayahs, 'إذا', undefined, undefined, 'L5');
      const expectedIdhaCount = tokenizeSurahCorpus(nisa, 'L5').filter(w => w === 'إذا').length;
      assert.strictEqual(idhaNisa.totalOccurrences, expectedIdhaCount);

      // 5. L3 mode must not implicitly expand surface words via L5 (hem stays 12:37 only, wehm matches 8 L3 'وهم' tokens without 'هم', Allah does not expand to تالله/والله)
      const yusufL3Hem = findMatchingAyahsForWord(yusuf.ayahs, 'هم', undefined, undefined, 'L3');
      assert.strictEqual(yusufL3Hem.totalOccurrences, 1, `${label} L3 'هم' in Yusuf must match strictly 1 occurrence`);
      assert.deepStrictEqual(yusufL3Hem.matchingAyahs.map(m => m.ayah.numberInSurah), [37]);

      const yusufL3Wehm = findMatchingAyahsForWord(yusuf.ayahs, 'وَهَمَّ', undefined, undefined, 'L3');
      assert.strictEqual(
        yusufL3Wehm.totalOccurrences,
        tokenizeSurahCorpus(yusuf, 'L3').filter(w => w === 'وهم').length,
        `${label} L3 'وَهَمَّ' must match only L3 'وهم' tokens`
      );

      const yusufL3Allah = findMatchingAyahsForWord(yusuf.ayahs, 'الله', undefined, undefined, 'L3');
      assert.strictEqual(
        yusufL3Allah.totalOccurrences,
        tokenizeSurahCorpus(yusuf, 'L3').filter(w => w === 'الله').length,
        `${label} L3 'الله' must not implicitly expand to والله/تالله/بالله`
      );
    }
  });

  test('10. Parity between SahabaClusterWordsAnalysis L5 raw pipeline, tokenizeSurahCorpus, and analyzeSurahLexiconAdvanced across all 7 clusters', () => {
    clearLexicalMetricsCache();

    for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
      for (const cDef of SAHABA_CLUSTERS) {
        const cSurahs = cDef.surahNumbers.map(num => corpus.find(s => s.number === num)!);

        // Path A: tokenizeSurahCorpus(..., 'L5')
        const tokTokens: string[] = [];
        const tokFreq = new Map<string, number>();

        // Path B: analyzeSurahLexiconAdvanced(..., false, true)
        const advFreq = new Map<string, number>();
        let advTotalTokens = 0;

        // Path C: SahabaClusterWordsAnalysis exact raw->L5 pipeline under DEFAULT_LEXICAL_OPTIONS
        const sahabaTokens: string[] = [];
        const sahabaFreq = new Map<string, number>();

        for (const s of cSurahs) {
          for (const t of tokenizeSurahCorpus(s, 'L5')) {
            tokTokens.push(t);
            tokFreq.set(t, (tokFreq.get(t) || 0) + 1);
          }

          const adv = analyzeSurahLexiconAdvanced(s, false, true, label);
          advTotalTokens += adv.totalTokens;
          for (const [w, cnt] of Object.entries(adv.rawWordCounts || {})) {
            advFreq.set(w, (advFreq.get(w) || 0) + cnt);
          }

          for (const ayah of s.ayahs) {
            const rawParts = (ayah.textUthmani || ayah.textSimple || '').split(/\s+/);
            for (const raw of rawParts) {
              const l3 = cleanQuranicWord(raw);
              if (!l3) continue;
              const baseWord = toCanonicalLexicalLemma(raw, { inputStage: 'raw' });
              let processed = stripWordPrefixes(baseWord, DEFAULT_LEXICAL_OPTIONS);
              processed = normalizeOrthography(processed, DEFAULT_LEXICAL_OPTIONS);
              if (isWordExcluded(processed, DEFAULT_LEXICAL_OPTIONS)) continue;
              sahabaTokens.push(processed);
              sahabaFreq.set(processed, (sahabaFreq.get(processed) || 0) + 1);
            }
          }
        }

        assert.strictEqual(sahabaTokens.length, tokTokens.length, `${label} C${cDef.id} N mismatch`);
        assert.strictEqual(advTotalTokens, tokTokens.length, `${label} C${cDef.id} adv N mismatch`);
        assert.strictEqual(sahabaFreq.size, tokFreq.size, `${label} C${cDef.id} V mismatch`);
        assert.strictEqual(advFreq.size, tokFreq.size, `${label} C${cDef.id} adv V mismatch`);

        const tokEH = computeLexicalEntropyAndHapax(tokFreq, tokTokens.length);
        const sahabaEH = computeLexicalEntropyAndHapax(sahabaFreq, sahabaTokens.length);
        assert.strictEqual(sahabaEH.hapaxCount, tokEH.hapaxCount, `${label} C${cDef.id} Hapax mismatch`);
        assert.ok(Math.abs(sahabaEH.entropyBits - tokEH.entropyBits) < 1e-12, `${label} C${cDef.id} Entropy mismatch`);

        const tokHDD = computeHDD(tokFreq, tokTokens.length, 42);
        const sahabaHDD = computeHDD(sahabaFreq, sahabaTokens.length, 42);
        assert.strictEqual(sahabaHDD, tokHDD, `${label} C${cDef.id} HD-D mismatch`);

        const tokMTLD = computeMTLD(tokTokens, 0.72).mtld;
        const sahabaMTLD = computeMTLD(sahabaTokens, 0.72).mtld;
        assert.strictEqual(sahabaMTLD, tokMTLD, `${label} C${cDef.id} MTLD mismatch`);
      }
    }
  });

  test('11. Linguistic policy & baseline invariants: L3 untouched, Warsh unresolved ان preserved, Hafs vs Warsh independent, 1-to-1 token preservation', () => {
    // Baseline standard remains L3/whitespace/stripDiacritics
    assert.strictEqual(BASELINE_STANDARD_PROFILE.wordRules.tokenizationStrategy, 'whitespace');
    assert.strictEqual(BASELINE_STANDARD_PROFILE.wordRules.stripDiacriticsInLexical, true);

    // L3 remains unchanged for هَمَّ/هُمْ and ثَمَّ/ثُمَّ
    assert.strictEqual(cleanQuranicWord('هَمَّ'), 'هم');
    assert.strictEqual(cleanQuranicWord('هُمْ'), 'هم');
    assert.strictEqual(cleanQuranicWord('ثَمَّ'), 'ثم');
    assert.strictEqual(cleanQuranicWord('ثُمَّ'), 'ثم');

    // Warsh 8 unresolved plain-alef ان tokens remain neutral 'ان'
    let warshNeutralAnCount = 0;
    for (const s of madaniCorpus) {
      warshNeutralAnCount += tokenizeSurahCorpus(s, 'L5').filter(w => w === 'ان').length;
    }
    assert.strictEqual(warshNeutralAnCount, 8);

    // Hafs 77,430 and Warsh 77,425 exact 1-to-1 token bijection between L3 and L5 in all 114 surahs
    let hafsTotalL3 = 0, hafsTotalL5 = 0;
    let warshTotalL3 = 0, warshTotalL5 = 0;
    for (const s of kufiCorpus) {
      const l3 = tokenizeSurahCorpus(s, 'L3');
      const l5 = tokenizeSurahCorpus(s, 'L5');
      assert.strictEqual(l3.length, l5.length, `Hafs Surah ${s.number} L3/L5 token length mismatch`);
      hafsTotalL3 += l3.length;
      hafsTotalL5 += l5.length;
    }
    for (const s of madaniCorpus) {
      const l3 = tokenizeSurahCorpus(s, 'L3');
      const l5 = tokenizeSurahCorpus(s, 'L5');
      assert.strictEqual(l3.length, l5.length, `Warsh Surah ${s.number} L3/L5 token length mismatch`);
      warshTotalL3 += l3.length;
      warshTotalL5 += l5.length;
    }
    assert.strictEqual(hafsTotalL3, 77430);
    assert.strictEqual(hafsTotalL5, 77430);
    assert.strictEqual(warshTotalL3, 77425);
    assert.strictEqual(warshTotalL5, 77425);

    // Hafs vs Warsh independence check
    clearLexicalMetricsCache();
    const gHafs = computeGlobalQuranLexicon(kufiCorpus, false, true, 'kufi');
    const gWarsh = computeGlobalQuranLexicon(madaniCorpus, false, true, 'madani');
    assert.notStrictEqual(gHafs.totalTokens, gWarsh.totalTokens);
    assert.notStrictEqual(gHafs.uniqueTypes, gWarsh.uniqueTypes);
  });

  test('12. Cache integrity across option toggles and clearLexicalMetricsCache / clearClientLexicalCaches', () => {
    clearClientLexicalCaches();
    const yusufHafs = kufiCorpus.find(s => s.number === 12)!;
    const yusufWarsh = madaniCorpus.find(s => s.number === 12)!;

    // 1. Toggling excludeStopwords & unifyLemmas must never return stale cached analysis
    const resL5All = analyzeSurahLexiconAdvanced(yusufHafs, false, true, 'kufi');
    const resL3All = analyzeSurahLexiconAdvanced(yusufHafs, false, false, 'kufi');
    const resL5NoStop = analyzeSurahLexiconAdvanced(yusufHafs, true, true, 'kufi');
    const resL3NoStop = analyzeSurahLexiconAdvanced(yusufHafs, true, false, 'kufi');

    assert.strictEqual(resL5All.unifyLemmas, true);
    assert.strictEqual(resL3All.unifyLemmas, false);
    assert.ok(resL5All.uniqueTypes < resL3All.uniqueTypes);
    assert.ok(resL5NoStop.totalTokens < resL5All.totalTokens);
    assert.strictEqual(resL5NoStop.rawWordCounts?.['وهم'], 1);
    assert.ok(resL3NoStop.totalTokens < resL3All.totalTokens);
    assert.ok(resL3NoStop.totalTokens > resL5NoStop.totalTokens);

    // 2. Switching mushaf (kufi vs madani) must remain isolated
    const resWarshL5All = analyzeSurahLexiconAdvanced(yusufWarsh, false, true, 'madani');
    assert.notStrictEqual(resWarshL5All.uniqueTypes, resL5All.uniqueTypes);

    // 3. Clearing cache recomputes a fresh object identical in value
    clearClientLexicalCaches();
    const resL5AllAfterClear = analyzeSurahLexiconAdvanced(yusufHafs, false, true, 'kufi');
    assert.notStrictEqual(resL5AllAfterClear, resL5All);
    assert.deepStrictEqual(resL5AllAfterClear, resL5All);
  });

  test('13. UI normalization labels & Quranic examples match actual corpus tokens and engine L3/L5 outputs', () => {
    // 1. Default engine level stays L3 (التطبيع الإملائي القياسي)
    assert.strictEqual(LEXICAL_NORMALIZATION_LEVELS.L3.isDefaultEngine, true);
    assert.strictEqual(LEXICAL_NORMALIZATION_LEVELS.L5.isDefaultEngine, false);
    assert.strictEqual(LEXICAL_NORMALIZATION_LEVELS.L3.label, 'التطبيع الإملائي القياسي');
    assert.strictEqual(LEXICAL_NORMALIZATION_LEVELS.L5.label, 'التوحيد المعجمي المحدود');

    // tokenizeSurahCorpus default matches explicit 'L3'
    const baqarah = kufiCorpus.find(s => s.number === 2)!;
    assert.deepStrictEqual(tokenizeSurahCorpus(baqarah), tokenizeSurahCorpus(baqarah, 'L3'));

    // 2. Every displayed Quranic example exists at its cited Surah:Ayah in Hafs corpus and produces exact L3 & L5 outputs
    for (const group of LEXICAL_NORMALIZATION_EXAMPLES) {
      assert.ok(group.tokens.length > 0);
      for (const ex of group.tokens) {
        const match = ex.ref.match(/(\d+):(\d+)$/);
        assert.ok(match, `Invalid ref format: ${ex.ref}`);
        const surahNum = Number(match[1]);
        const ayahNum = Number(match[2]);
        const surah = kufiCorpus.find(s => s.number === surahNum)!;
        const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum)!;
        const ayahTokens = (ayah.textUthmani || '').trim().split(/\s+/);
        assert.ok(
          ayahTokens.includes(ex.raw),
          `Token "${ex.raw}" must exist verbatim at ${ex.ref}`
        );
        assert.strictEqual(
          cleanQuranicWord(ex.raw),
          ex.l3,
          `L3 output mismatch for ${ex.raw} (${ex.ref})`
        );
        assert.strictEqual(
          toCanonicalLexicalLemma(ex.raw, { inputStage: 'raw' }),
          ex.l5,
          `L5 output mismatch for ${ex.raw} (${ex.ref})`
        );
      }
    }

    // 3. Statistical outputs remain completely unchanged
    const gL3 = computeGlobalQuranLexicon(kufiCorpus, false, false, 'kufi');
    const gL5 = computeGlobalQuranLexicon(kufiCorpus, false, true, 'kufi');
    assert.strictEqual(gL3.totalTokens, 77430);
    assert.strictEqual(gL3.uniqueTypes, 14878);
    assert.strictEqual(gL5.totalTokens, 77430);
    assert.strictEqual(gL5.uniqueTypes, 14845);
  });
});
