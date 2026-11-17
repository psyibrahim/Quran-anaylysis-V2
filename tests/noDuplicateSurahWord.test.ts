import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import surahsHafs from '../src/data/surahs.json';
import surahsMadani from '../src/data/madani/surahs_madani.json';
import corpusHafs from '../src/data/quranCorpus.json';
import corpusMadani from '../src/data/madani/quranCorpus_madani.json';
import { QURAN_60_AHZAB } from '../src/data/quranHizbBoundaries';
import { formatSurahName, getCleanSurahName } from '../src/utils/arabic';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, '../src');

const DUPLICATE_SURAH_RE = /س[\u064B-\u065F]*و[\u064B-\u065F\u0670]*ر[\u064B-\u065F]*[ةه][\u064B-\u065F]*\s*[:：]?\s*س[\u064B-\u065F]*و[\u064B-\u065F\u0670]*ر[\u064B-\u065F]*[ةه]/;

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('No Duplicate "سورة" Prefix Regression Suite', () => {
  test('1. formatSurahName & getCleanSurahName never produce duplicate "سورة" across Hafs, Warsh, and Hizb boundaries', () => {
    for (const s of surahsHafs) {
      const formatted = formatSurahName(s.name);
      assert.ok(!DUPLICATE_SURAH_RE.test(formatted), `Hafs formatted surah duplicated: ${formatted}`);
      assert.ok(!DUPLICATE_SURAH_RE.test(`في ${formatted}`), `Hafs with preposition duplicated: ${formatted}`);
      assert.ok(!DUPLICATE_SURAH_RE.test(`أعلى سورة: ${getCleanSurahName(s.name)}`), `Hafs clean duplicated: ${s.name}`);
    }

    for (const s of surahsMadani) {
      const formatted = formatSurahName(s.name);
      assert.ok(!DUPLICATE_SURAH_RE.test(formatted), `Warsh formatted surah duplicated: ${formatted}`);
      assert.ok(!DUPLICATE_SURAH_RE.test(`أعلى سورة: ${getCleanSurahName(s.name)}`), `Warsh clean duplicated: ${s.name}`);
    }

    for (const h of QURAN_60_AHZAB) {
      const formatted = formatSurahName(h.surahName);
      assert.ok(!DUPLICATE_SURAH_RE.test(formatted), `Hizb formatted surah duplicated: ${formatted}`);
    }
  });

  test('2. computeUnifiedWordComparison returns clean surahName in both Hafs and Warsh (Madani) readings', () => {
    const hafsReport = computeUnifiedWordComparison(
      corpusHafs as any,
      ['الله'],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'hafs',
      'all',
      [],
      []
    );
    const madaniReport = computeUnifiedWordComparison(
      corpusMadani as any,
      ['الله'],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'warsh',
      'all',
      [],
      []
    );

    assert.ok(hafsReport.matchingAyahs.length > 0, 'Hafs report should have matching ayahs');
    assert.ok(madaniReport.matchingAyahs.length > 0, 'Madani report should have matching ayahs');

    for (const ayah of hafsReport.matchingAyahs.slice(0, 20)) {
      assert.ok(!/^س[\u064B-\u065F]*و/.test(ayah.surahName), `Hafs surahName should be clean: ${ayah.surahName}`);
      assert.ok(!DUPLICATE_SURAH_RE.test(`سورة ${ayah.surahName}`), `Hafs prefixed surahName duplicated: ${ayah.surahName}`);
    }

    for (const ayah of madaniReport.matchingAyahs.slice(0, 20)) {
      assert.ok(!/^س[\u064B-\u065F]*و/.test(ayah.surahName), `Madani surahName should be clean: ${ayah.surahName}`);
      assert.ok(!DUPLICATE_SURAH_RE.test(`سورة ${ayah.surahName}`), `Madani prefixed surahName duplicated: ${ayah.surahName}`);
    }
  });

  test('3. Static Audit: No source file prefixes "سورة" before formatSurahName or raw surah.name', () => {
    const files = collectSourceFiles(SRC_ROOT);
    const forbiddenPatterns = [
      /سورة\s*[:：]?\s*(\$\{|\{)\s*formatSurahName\(/,
      /سورة\s*[:：]?\s*\$\{surah\.name\}/,
      /أعلى سورة:\s*\$\{[^}]*\.name\}/,
      /سورة\s+\{activeInspectionData\.point\.definition\.surahName\}/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split(/\r?\n/);

      lines.forEach((line, idx) => {
        const lineNum = idx + 1;
        // Skip JSDoc comment examples in arabic.ts
        if (file.endsWith(path.join('utils', 'arabic.ts')) && line.trim().startsWith('*')) {
          return;
        }
        assert.ok(
          !DUPLICATE_SURAH_RE.test(line),
          `Found consecutive "سورة سورة" in ${path.relative(SRC_ROOT, file)}:${lineNum}: ${line.trim()}`
        );
        for (const pat of forbiddenPatterns) {
          assert.ok(
            !pat.test(line),
            `Found unsafe surah prefix pattern (${pat}) in ${path.relative(SRC_ROOT, file)}:${lineNum}: ${line.trim()}`
          );
        }
      });
    }
  });
});
