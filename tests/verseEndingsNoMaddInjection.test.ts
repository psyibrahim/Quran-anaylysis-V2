import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus } from '../src/types';
import {
  DEFAULT_LEVEL1_CONFIG,
  Level1GroupingCriterion,
  Level1StandardConfig
} from '../src/types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  classifyLevel1VerseEnding,
  cloneLevel1Config,
  extractVerseEndingFeatures,
  filterAyahsByLevel1Category
} from '../src/utils/verseEndingsLevel1Engine';
import {
  analyzeCorpusVerseEndings,
  analyzeSurahVerseEndings
} from '../src/utils/verseEndings';

const ROOT = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

function stripNonBaseArabic(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

function stripKeepMaddah(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u0652\u0654-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

function makeAllCollapsedConfig(
  criterion: Level1GroupingCriterion,
  granularity: 'broad' | 'subdivided' | 'detailed_no_merge' = 'broad',
  customBasis: 'phonological' | 'orthographic' = 'phonological'
): Level1StandardConfig {
  const cfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cfg.groupingCriterion = criterion;
  cfg.granularity = granularity;
  cfg.diacritics.preserveMadd = false;
  cfg.normalization.collapseMaddAndLeen = true;
  if (criterion === 'custom') {
    cfg.customParams.basis = customBasis;
    cfg.customParams.includePrevSegment = true;
    cfg.customParams.charCount = 4;
  }
  return cfg;
}

test('Affected Surah 1 and benchmark Quranic words preserve original text and never inject "مد"', () => {
  const fatihah = kufiCorpus[0];
  const fullWordWithCollapse = makeAllCollapsedConfig('full_word_ending');
  const fullAnalysis = analyzeSurahLevel1WithConfig(fatihah, fullWordWithCollapse);

  // Verify Surah 1 words (الرحيم، العلمين، نستعين، المستقيم، الضالين) stay intact in full_word_ending
  const expectedWords = ['الرحيم', 'العلمين', 'نستعين', 'المستقيم', 'الضالين'];
  for (const w of expectedWords) {
    assert.ok(
      fullAnalysis.categories.some(c => c.key === w && c.label === w),
      `Expected clean full word category "${w}", got keys: ${fullAnalysis.categories.map(c => c.key).join(', ')}`
    );
  }
  for (const item of fullAnalysis.items) {
    assert.ok(!item.key.includes('مد') && !item.label.includes('مد'));
    assert.ok(!item.lastWord.includes('مد') && !item.rawLastWord.includes('مد'));
    assert.equal(item.ruleBadge, undefined);
  }

  // Verify collapsed phonological modes emit clean Maddah sign + independent ruleBadge (never "[مد]")
  for (const criterion of ['rawiy_with_prev', 'phonetic_ending', 'last_3_chars', 'last_4_chars'] as const) {
    const cfg = makeAllCollapsedConfig(criterion);
    const res1 = classifyLevel1VerseEnding(fatihah.ayahs[0].textUthmani, cfg); // 1:1 ٱلرَّحِيمِ
    const res2 = classifyLevel1VerseEnding(fatihah.ayahs[1].textUthmani, cfg); // 1:2 ٱلْعَٰلَمِينَ
    const res7 = classifyLevel1VerseEnding(fatihah.ayahs[6].textUthmani, cfg); // 1:7 ٱلضَّآلِّينَ
    for (const r of [res1, res2, res7]) {
      assert.ok(!r.key.includes('مد') && !r.label.includes('مد'), `Criterion ${criterion} injected مد into ${r.key}`);
      assert.ok(!r.subKey.includes('مد'), `Criterion ${criterion} injected مد into subKey ${r.subKey}`);
      assert.ok(!r.lastWord.includes('مد') && !r.rawLastWord.includes('مد'));
      assert.equal(r.ruleBadge, 'مد مدمج', `Expected separate ruleBadge for collapsed Madd in ${criterion}`);
    }
  }

  // Words that legitimately contain base letters م+د (like أَحْمَدُ or مُحَمَّدٌ or مَدًّا) are preserved intact
  const muhammadRes = classifyLevel1VerseEnding('مُحَمَّدٌ', fullWordWithCollapse);
  assert.equal(muhammadRes.key, 'محمد');
  assert.equal(muhammadRes.rawLastWord, 'مُحَمَّدٌ');
  const maddanRes = classifyLevel1VerseEnding('مَدًّا', fullWordWithCollapse);
  assert.equal(maddanRes.key, 'مدا');
  assert.equal(maddanRes.rawLastWord, 'مَدًّا');
});

test('Exhaustive Hafs (6,236) & Warsh (6,214) scan across ALL 8 criteria: zero "[مد]" or synthetic "مد" inside any word/key/label', () => {
  const criteriaConfigs: Level1StandardConfig[] = [
    makeAllCollapsedConfig('rawiy', 'detailed_no_merge'),
    makeAllCollapsedConfig('rawiy_with_prev', 'subdivided'),
    makeAllCollapsedConfig('last_2_chars', 'subdivided'),
    makeAllCollapsedConfig('last_3_chars', 'subdivided'),
    makeAllCollapsedConfig('last_4_chars', 'subdivided'),
    makeAllCollapsedConfig('full_word_ending', 'subdivided'),
    makeAllCollapsedConfig('phonetic_ending', 'subdivided'),
    makeAllCollapsedConfig('custom', 'subdivided', 'phonological'),
    makeAllCollapsedConfig('custom', 'subdivided', 'orthographic')
  ];

  for (const [mushafName, corpus] of [
    ['Hafs', kufiCorpus],
    ['Warsh', madaniCorpus]
  ] as const) {
    // Also verify Level 2 never injects "مد"
    const l2Corpus = analyzeCorpusVerseEndings(corpus);
    for (const c of l2Corpus.categories) {
      assert.ok(!c.pattern.includes('مد'), `${mushafName} Level 2 pattern contains مد: ${c.pattern}`);
    }
    for (const s of corpus) {
      const l2Surah = analyzeSurahVerseEndings(s);
      for (const ve of l2Surah.verseEndings) {
        assert.ok(!ve.pattern.includes('مد'), `${mushafName} ${s.number}:${ve.verseNumber} L2 pattern contains مد`);
      }
    }

    for (const cfg of criteriaConfigs) {
      const corpusAnalysis = analyzeCorpusLevel1WithConfig(corpus, cfg);
      assert.equal(corpusAnalysis.totalUnclassified, 0);

      for (const cat of corpusAnalysis.categories) {
        assert.ok(!cat.key.includes('[مد') && !cat.key.includes('مد]'), `${mushafName} ${cfg.groupingCriterion}: ${cat.key}`);
        assert.ok(!cat.label.includes('[مد') && !cat.label.includes('مد]'), `${mushafName} ${cfg.groupingCriterion}: ${cat.label}`);
      }

      for (const surah of corpus) {
        const sa = analyzeSurahLevel1WithConfig(surah, cfg);
        assert.ok(!sa.dominantLabel.includes('[مد') && !sa.dominantLabel.includes('مد]'));

        for (const item of sa.items) {
          const ayah = surah.ayahs[item.verseNumber - 1];
          const feat = extractVerseEndingFeatures(ayah.textUthmani);
          assert.equal(item.rawLastWord, feat.rawLastWord);
          assert.equal(item.lastWord, feat.displayLastWord);

          // Never contains bracketed [مد], and synthesized labels/keys never contain double-tatweel artefacts
          for (const field of [item.key, item.label, item.subKey, item.lastWord, item.rawLastWord]) {
            assert.ok(!field.includes('[مد') && !field.includes('مد]'), `${mushafName} ${surah.number}:${item.verseNumber} ${cfg.groupingCriterion}: ${field}`);
          }
          for (const field of [item.key, item.label, item.subKey]) {
            assert.ok(!field.includes('ــ'), `${mushafName} ${surah.number}:${item.verseNumber} ${cfg.groupingCriterion} double tatweel: ${field}`);
          }

          // If the string contains consecutive "مد" (even after stripping tashkeel except Maddah \u0653),
          // the source Quranic word itself must legitimately contain consecutive م then د
          const normalizedWord = stripNonBaseArabic(feat.rawLastWord);
          const wordActuallyHasMemDal = normalizedWord.includes('مد');
          if (!wordActuallyHasMemDal) {
            assert.ok(
              !stripKeepMaddah(item.key).includes('مد') &&
                !stripKeepMaddah(item.label).includes('مد') &&
                !stripKeepMaddah(item.subKey).includes('مد'),
              `${mushafName} ${surah.number}:${item.verseNumber} (${feat.rawLastWord}) under ${cfg.groupingCriterion} synthesized "مد": key=${item.key}, label=${item.label}, subKey=${item.subKey}`
            );
          }
        }
      }
    }
  }

  // Modal match helper carries independent ruleBadge cleanly
  const surah1 = kufiCorpus[0];
  const modalRes = filterAyahsByLevel1Category(
    surah1.ayahs,
    makeAllCollapsedConfig('rawiy_with_prev'),
    'ـٓم'
  );
  assert.ok(modalRes.matchedAyahs.length >= 2);
  for (const m of modalRes.matchedAyahs) {
    assert.equal(m.ruleBadge, 'مد مدمج');
    assert.ok(!m.rhymeEnding.includes('مد'));
    assert.ok(!m.lastWord.includes('مد') && !m.rawLastWord.includes('مد'));
  }
});
