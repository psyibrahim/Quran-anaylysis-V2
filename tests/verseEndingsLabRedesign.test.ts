import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('VerseEndingsLab Independent Classification Architecture Suite', () => {
  const verseEndingsFilePath = path.resolve(__dirname, '../src/components/VerseEndingsLab.tsx');
  const rhymeModalFilePath = path.resolve(__dirname, '../src/components/RhymeVersesModal.tsx');
  const labContent = fs.readFileSync(verseEndingsFilePath, 'utf-8');
  const modalContent = fs.readFileSync(rhymeModalFilePath, 'utf-8');

  it('1. Displays independent structural ending KPIs and removes merging phonetic families', () => {
    assert.ok(labContent.includes('نمط الفاصلة السائد'), 'Must show Dominant Independent Pattern KPI');
    assert.ok(labContent.includes('مؤشر التجانس البنيوي'), 'Must show Uniformity Score KPI');
    assert.ok(labContent.includes('التحولات والحفظ العددي'), 'Must show Conservation & Shift KPI');
    assert.ok(!labContent.includes('العوائل الصوتية'), 'Must NOT include legacy merging العوائل الصوتية section');
    assert.ok(!labContent.includes('familyFrequencies'), 'Must NOT reference familyFrequencies');
  });

  it('2. Includes Full-Mushaf Index, Zero-Threshold Display, and Active Mushaf Separation', () => {
    assert.ok(labContent.includes('analyzeCorpusVerseEndings'), 'Must use analyzeCorpusVerseEndings for full Mushaf index');
    assert.ok(labContent.includes('corpus-index'), 'Must include Full-Mushaf Corpus Index tab');
    assert.ok(labContent.includes('غير مصنف'), 'Must expose explicit unclassified category');
    assert.ok(labContent.includes('activeMushaf'), 'Must respect activeMushaf (Hafs vs Warsh)');
  });

  it('3. 114 Surahs Atlas uses independent endings and supports sorting and searching', () => {
    assert.ok(labContent.includes('filteredAtlas.map'), 'Must render filtered 114 surahs atlas');
    assert.ok(labContent.includes('dominantEndingPercentage'), 'Must track dominant ending percentage');
    assert.ok(labContent.includes('uniformityScore'), 'Must track structural uniformity score');
  });

  it('4. RhymeVersesModal supports both single-surah and full-corpus pattern scopes with pagination', () => {
    assert.ok(labContent.includes('openRhymeModal'), 'Must trigger rhyme modal correctly');
    assert.ok(labContent.includes('<RhymeVersesModal'), 'Must render RhymeVersesModal');
    assert.ok(labContent.includes("'pattern'"), 'Supports independent pattern modal');
    assert.ok(modalContent.includes("effectiveScope === 'corpus'"), 'RhymeVersesModal must support corpus-wide occurrences');
    assert.ok(modalContent.includes('PAGE_SIZE'), 'RhymeVersesModal must paginate large occurrence sets');
  });
});
