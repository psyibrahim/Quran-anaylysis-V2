import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

describe('Lexical Surah Simulator Popup Modal Compact Layout Audit', () => {

  test('1. Modal structure has compact vertical spacing and expanded content viewport', () => {
    const filePath = path.resolve(process.cwd(), 'src/components/LexicalSurahSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 1. Reduced outer padding & spacing
    assert.ok(content.includes('p-3 sm:p-4 space-y-2.5'), 'Outer modal container must use compact padding (p-3 sm:p-4 space-y-2.5)');
    assert.ok(!content.includes('p-4 sm:p-6 space-y-5'), 'Should not have excessive outer padding (p-4 sm:p-6 space-y-5)');

    // 2. Streamlined header without bulky 12x12 emblem
    assert.ok(!content.includes('w-12 h-12 rounded-[8px]'), 'Bulky emblem box must be removed in favor of compact inline badge');
    assert.ok(content.includes('سورة {inspectedSurahData.surahNumber}'), 'Surah number must be preserved in compact badge');
    assert.ok(content.includes('سورة {inspectedSurahData.surahName}'), 'Surah name must be preserved');

    // 3. Compact action controls and close button
    assert.ok(content.includes('aria-label="إغلاق النافذة"'), 'Accessible close button must be present');

    // 4. Compact metrics summary and word pills
    assert.ok(content.includes('عدد الآيات:'), 'Preserves total ayahs count');
    assert.ok(content.includes('الآيات الشاهدة:'), 'Preserves matching ayahs count');
    assert.ok(content.includes('إجمالي التكرار:'), 'Preserves total word occurrences in surah');
    assert.ok(content.includes('{item.percentageOfWord}٪'), 'Preserves word occurrence percentage');

    // 5. Expanded scrollable content area
    assert.ok(content.includes('max-h-[66vh] sm:max-h-[70vh]'), 'Verses container must have expanded height (66vh-70vh)');
  });

  test('2. All interactive features are intact in popup modal', () => {
    const filePath = path.resolve(process.cwd(), 'src/components/LexicalSurahSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    assert.ok(content.includes('handleNavigateSurah'), 'Surah navigation prev/next must be preserved');
    assert.ok(content.includes('onOpenInReader'), 'Open in reader button must be preserved');
    assert.ok(content.includes('setModalWordFilter'), 'Word filtering buttons must be preserved');
    assert.ok(content.includes('modalSearchQuery'), 'Search input must be preserved');
    assert.ok(content.includes('setAyahLayout'), 'Parallel vs Sequential view toggle must be preserved');
    assert.ok(content.includes('HighlightedAyahText'), 'Highlighted ayah text must be preserved');
    assert.ok(content.includes('handleCopyCitation'), 'Copy citation button must be preserved');
  });
});
