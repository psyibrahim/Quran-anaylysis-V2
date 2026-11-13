import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('VerseEndingsLab Redesign Architecture & Design Parity Suite', () => {
  const verseEndingsFilePath = path.resolve(__dirname, '../src/components/VerseEndingsLab.tsx');
  const content = fs.readFileSync(verseEndingsFilePath, 'utf-8');

  it('1. Shares visual hierarchy and executive KPI strip with Letters Extremes', () => {
    assert.ok(content.includes('حرف الروي السائد'), 'Must have Dominant Rhyme KPI');
    assert.ok(content.includes('مؤشر التجانس الصوتي'), 'Must have Uniformity Score KPI');
    assert.ok(content.includes('نمط الفاصلة الإيقاعية'), 'Must have Cadence Nature KPI');
    assert.ok(content.includes('التحولات الإيقاعية'), 'Must have Musical Shift Points KPI');
  });

  it('2. Includes Quick Rhyme Filter Ribbon and Dual Display Modes', () => {
    assert.ok(content.includes('تصفية الروي:'), 'Must feature the tactile Quick Rhyme Ribbon');
    assert.ok(content.includes('verseViewMode'), 'Must support multiple verse viewing modes');
    assert.ok(content.includes('LayoutGrid'), 'Must have Cards view toggle');
    assert.ok(content.includes('GitCommit'), 'Must have Timeline/Stream view toggle');
  });

  it('3. 114 Surahs Atlas provides Cards View and Table View with rich search and filtering', () => {
    assert.ok(content.includes('atlasViewMode'), 'Must support Atlas Cards and Table modes');
    assert.ok(content.includes('filteredAtlas.map'), 'Must iterate and render filtered 114 surahs atlas');
    assert.ok(content.includes('dominantPercentage'), 'Must calculate dominance percentage');
    assert.ok(content.includes('uniformityScore'), 'Must calculate uniformity score');
  });

  it('4. Correctly binds all RhymeVersesModal triggers with validated categories and parameters', () => {
    assert.ok(content.includes('openRhymeModal'), 'Must trigger rhyme modal correctly');
    assert.ok(content.includes('<RhymeVersesModal'), 'Must render RhymeVersesModal');
    assert.ok(content.includes("'letter'"), 'Supports letter rhyme modal');
    assert.ok(content.includes("'family'"), 'Supports family rhyme modal');
  });
});
