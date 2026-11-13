import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Heritage Theme Consistency & Verse Endings Lab Layout Test Suite
 *
 * Verifies that:
 * 1. VerseEndingsLab and LettersLab use canonical manuscript tokens instead of stark white.
 * 2. Solid 'bg-white' is removed from all containers, inputs, selects, and table bodies.
 * 3. VerseEndingsLab header uses xl:flex-row with responsive, non-cramped title and balanced controls.
 * 4. Heatmap matrix and sticky cells use manuscript surface colors.
 */

describe('Heritage Theme Consistency & Verse Endings Lab Layout Suite', () => {
  const verseEndingsFilePath = path.resolve(__dirname, '../src/components/VerseEndingsLab.tsx');
  const lettersLabFilePath = path.resolve(__dirname, '../src/components/LettersLab.tsx');
  const rhymeModalFilePath = path.resolve(__dirname, '../src/components/RhymeVersesModal.tsx');

  const verseEndingsContent = fs.readFileSync(verseEndingsFilePath, 'utf-8');
  const lettersLabContent = fs.readFileSync(lettersLabFilePath, 'utf-8');
  const rhymeModalContent = fs.readFileSync(rhymeModalFilePath, 'utf-8');

  it('1. VerseEndingsLab header uses non-cramped responsive layout with xl:flex-row and balanced toolbar', () => {
    assert.ok(
      verseEndingsContent.includes('flex flex-col xl:flex-row xl:items-center justify-between gap-4'),
      'VerseEndingsLab header banner must use xl:flex-row so title has 100% breathing room on viewports < 1280px'
    );
    assert.ok(
      verseEndingsContent.includes('min-w-0 flex-1'),
      'VerseEndingsLab title container must have min-w-0 flex-1'
    );
    assert.ok(
      verseEndingsContent.includes('bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]'),
      'Surah select input must use theme surface tokens instead of pure white'
    );
  });

  it('2. VerseEndingsLab removes solid bg-white from containers, tooltips, and atlas filters', () => {
    assert.ok(
      !verseEndingsContent.includes("'bg-white border-ink-200 shadow-sm'"),
      'Sub-tab 1 container must not use stark bg-white'
    );
    assert.ok(
      verseEndingsContent.includes("bg-[#FBF9F2] border-[#DED8C9]"),
      'Sub-tab 1 container must use manuscript card tokens bg-[#FBF9F2]'
    );
    assert.ok(
      !verseEndingsContent.includes("backgroundColor: isDark ? '#121C1B' : '#ffffff'"),
      'Chart Tooltip must not have hardcoded #ffffff background'
    );
    assert.ok(
      verseEndingsContent.includes("backgroundColor: isDark ? '#172322' : '#FBF9F2'"),
      'Chart Tooltip must use theme tokens'
    );
  });

  it('3. LettersLab Heatmap matrix and controls eliminate stark white backgrounds', () => {
    assert.ok(
      !lettersLabContent.includes("isLight ? 'bg-white border-ink-200 shadow-xs'"),
      'Heatmap controls wrapper must not use bg-white'
    );
    assert.ok(
      !lettersLabContent.includes("isLight ? 'bg-white border-ink-200'"),
      'Heatmap grid container must not use bg-white'
    );
    assert.ok(
      !lettersLabContent.includes("divide-ink-200 bg-white"),
      'Heatmap table tbody must not have solid bg-white'
    );
    assert.ok(
      !lettersLabContent.includes("bg-white group-hover:bg-[#FAF8F2] border-ink-200"),
      'Sticky Surah cells in Heatmap must not have solid bg-white'
    );
    assert.ok(
      lettersLabContent.includes("bg-[#FBF9F2] group-hover:bg-[#F1ECE0] border-[#DED8C9]"),
      'Sticky Surah cells in Heatmap must use manuscript surface tokens'
    );
  });

  it('4. RhymeVersesModal uses manuscript palette tokens instead of stark white surfaces', () => {
    assert.ok(
      !rhymeModalContent.includes("isLight \n                ? 'bg-white/80"),
      'RhymeVersesModal header must not use bg-white/80'
    );
    assert.ok(
      !rhymeModalContent.includes("isLight\n                          ? 'bg-white border-[#DED8C9]"),
      'Ayah cards inside RhymeVersesModal must not use bg-white'
    );
    assert.ok(
      rhymeModalContent.includes("bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50"),
      'Ayah cards inside RhymeVersesModal must use manuscript card background'
    );
  });
});
