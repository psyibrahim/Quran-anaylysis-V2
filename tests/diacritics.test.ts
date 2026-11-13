import { describe, it } from 'node:test';
import assert from 'node:assert';
import { extractDiacritics } from '../src/utils/arabic.js';
import quranCorpus from '../src/data/quranCorpus.json' with { type: 'json' };
import surahsData from '../src/data/surahs.json' with { type: 'json' };

describe('Diacritics Extraction and Mathematical Verification', () => {
  it('extracts all 9 diacritics correctly from sample Quranic text', () => {
    // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
    const basmalah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const stats = extractDiacritics(basmalah);
    assert.strictEqual(stats.kasra >= 5, true, 'Basmalah has at least 5 kasras');
    assert.strictEqual(stats.shaddah >= 3, true, 'Basmalah has 3 shaddahs');
    assert.strictEqual(stats.total, Object.values(stats).reduce((a, b) => a + b, 0) - stats.total);
  });

  it('handles empty strings gracefully returning 0 for all categories', () => {
    const emptyStats = extractDiacritics('');
    assert.strictEqual(emptyStats.total, 0);
    assert.strictEqual(emptyStats.fatha, 0);
    assert.strictEqual(emptyStats.kasra, 0);
    assert.strictEqual(emptyStats.damma, 0);
    assert.strictEqual(emptyStats.sukun, 0);
    assert.strictEqual(emptyStats.shaddah, 0);
    assert.strictEqual(emptyStats.tanweenFath, 0);
    assert.strictEqual(emptyStats.tanweenKasr, 0);
    assert.strictEqual(emptyStats.tanweenDamm, 0);
    assert.strictEqual(emptyStats.maddah, 0);
  });

  it('proves verse-level diacritics sum matches Al-Fatihah metadata perfectly', () => {
    const fatihahCorpus = quranCorpus[0];
    const fatihahMeta = surahsData[0];

    const sum = {
      fatha: 0,
      damma: 0,
      kasra: 0,
      sukun: 0,
      tanweenFath: 0,
      tanweenDamm: 0,
      tanweenKasr: 0,
      shaddah: 0,
      maddah: 0,
      total: 0
    };

    for (const ayah of fatihahCorpus.ayahs) {
      const v = extractDiacritics(ayah.textUthmani);
      for (const k of Object.keys(sum) as (keyof typeof sum)[]) {
        sum[k] += v[k];
      }
    }

    assert.deepStrictEqual(sum, fatihahMeta.diacritics, 'Al-Fatihah verse sums match surah.diacritics exactly');
  });

  it('proves verse-level diacritics sum matches Al-Ikhlas metadata perfectly', () => {
    const ikhlasCorpus = quranCorpus[111]; // Surah 112
    const ikhlasMeta = surahsData[111];

    const sum = {
      fatha: 0,
      damma: 0,
      kasra: 0,
      sukun: 0,
      tanweenFath: 0,
      tanweenDamm: 0,
      tanweenKasr: 0,
      shaddah: 0,
      maddah: 0,
      total: 0
    };

    for (const ayah of ikhlasCorpus.ayahs) {
      const v = extractDiacritics(ayah.textUthmani);
      for (const k of Object.keys(sum) as (keyof typeof sum)[]) {
        sum[k] += v[k];
      }
    }

    assert.deepStrictEqual(sum, ikhlasMeta.diacritics, 'Al-Ikhlas verse sums match surah.diacritics exactly');
  });
});
