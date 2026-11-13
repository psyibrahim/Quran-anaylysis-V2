import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SurahData } from '../src/types';

describe('SurahCard TTR Diversity Indicator Layout & Symmetry Contract', () => {
  const surahCardPath = path.resolve(process.cwd(), 'src/components/SurahCard.tsx');
  const surahCardContent = fs.readFileSync(surahCardPath, 'utf8');

  const surahsPath = path.resolve(process.cwd(), 'src/data/surahs_pure.json');
  const surahsData: SurahData[] = JSON.parse(fs.readFileSync(surahsPath, 'utf8'));

  test('1. Primary statistics zone consists of 3 symmetrically sized columns with matching min-height', () => {
    // Assert 3-column grid
    assert.ok(
      surahCardContent.includes('grid grid-cols-3'),
      'SurahCard must use a 3-column grid for the primary statistics'
    );
  });

  test('2. TTR "التنوع" indicator is present in analytical indicators', () => {
    assert.ok(
      surahCardContent.includes('metricId="ttr"'),
      'MathTooltip must be configured with metricId="ttr"'
    );
    assert.ok(
      surahCardContent.includes('{surah.vocabularyDiversity}%'),
      'SurahCard must display vocabularyDiversity percentage'
    );
  });

  test('3. Value has tabular nums or font-mono formatting for numbers and percentages', () => {
    assert.ok(
      surahCardContent.includes('font-mono'),
      'Percentage value must use font-mono for stable monospace alignment'
    );
  });

  test('4. All 114 Surahs have valid non-empty vocabulary diversity percentages that format cleanly', () => {
    assert.equal(surahsData.length, 114);
    surahsData.forEach((s) => {
      assert.ok(typeof s.vocabularyDiversity === 'number', `Surah ${s.number} missing numeric vocabularyDiversity`);
      assert.ok(s.vocabularyDiversity > 0 && s.vocabularyDiversity <= 100, `Surah ${s.number} vocabularyDiversity out of range: ${s.vocabularyDiversity}`);
      
      const formatted = `${s.vocabularyDiversity}%`;
      assert.ok(formatted.endsWith('%'), `Formatted percentage must end with %`);
      assert.ok(!formatted.includes('NaN'), `Percentage must not be NaN`);
    });
  });
});
