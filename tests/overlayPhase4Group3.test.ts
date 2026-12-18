import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Phase 4 - Group 3: MathTooltip & SurahComparator Menus Migration Contract', () => {
  const rootDir = process.cwd();

  const mathTooltipPath = path.resolve(rootDir, 'src/components/MathTooltip.tsx');
  const surahComparatorPath = path.resolve(rootDir, 'src/components/SurahComparator.tsx');
  const useFloatingPositionPath = path.resolve(rootDir, 'src/components/overlay/useFloatingPosition.ts');

  const mathTooltipContent = fs.readFileSync(mathTooltipPath, 'utf8');
  const surahComparatorContent = fs.readFileSync(surahComparatorPath, 'utf8');
  const useFloatingPositionContent = fs.readFileSync(useFloatingPositionPath, 'utf8');

  test('1. Floating position engine supports arrowLeft calculation for academic tooltips', () => {
    assert.ok(
      useFloatingPositionContent.includes('arrowLeft?: number') || useFloatingPositionContent.includes('arrowLeft: number'),
      'FloatingCoordinates must expose arrowLeft coordinate'
    );
    assert.ok(
      useFloatingPositionContent.includes('targetCenterX') && useFloatingPositionContent.includes('arrowLeft'),
      'useFloatingPosition must calculate arrowLeft relative to trigger center'
    );
  });

  test('2. MathTooltip is migrated to centralized Overlay Architecture via TermExplainerModal -> Modal', () => {
    const termExplainerSrc = fs.readFileSync(
      path.resolve(rootDir, 'src/components/ui/TermExplainerModal.tsx'),
      'utf8'
    );
    const modalSrc = fs.readFileSync(
      path.resolve(rootDir, 'src/components/overlay/Modal.tsx'),
      'utf8'
    );

    // MathTooltip delegates presentation to TermExplainerModal (centralized Modal)
    assert.ok(
      mathTooltipContent.includes('<TermExplainerModal'),
      'MathTooltip must render centralized TermExplainerModal'
    );
    assert.ok(
      termExplainerSrc.includes("import { Modal } from '../overlay/Modal'") &&
      termExplainerSrc.includes('<Modal'),
      'TermExplainerModal must use centralized overlay Modal'
    );

    // Underlying Modal enforces central registration and portal root
    assert.ok(
      modalSrc.includes('useOverlayRegistration'),
      'Overlay Modal must use useOverlayRegistration'
    );
    assert.ok(
      modalSrc.includes('getOverlayRoot'),
      'Overlay Modal must render into central getOverlayRoot container'
    );

    // Mathematical fidelity preserved
    assert.ok(
      mathTooltipContent.includes('metric.formula') || mathTooltipContent.includes('formula'),
      'MathTooltip must preserve mathematical formulas'
    );
    assert.ok(
      mathTooltipContent.includes('metric.meaning') && mathTooltipContent.includes('metric.howCalculated'),
      'MathTooltip must preserve meaning and calculation breakdown'
    );
  });

  test('3. SurahComparator card selector uses central Popover with search and filters', () => {
    // Popover imported
    assert.ok(
      surahComparatorContent.includes("import { Popover } from './overlay/Popover'") ||
      surahComparatorContent.includes("from './overlay/Popover'"),
      'SurahComparator must import central Popover'
    );

    // ComparatorSurahPicker exists
    assert.ok(
      surahComparatorContent.includes('ComparatorSurahPicker'),
      'SurahComparator must define or use ComparatorSurahPicker'
    );

    // Filter categories (all, meccan, medinan)
    assert.ok(
      surahComparatorContent.includes("'meccan'") && surahComparatorContent.includes("'medinan'"),
      'ComparatorSurahPicker must support Meccan and Medinan category filters'
    );

    // Real-time search query
    assert.ok(
      surahComparatorContent.includes('searchQuery') && surahComparatorContent.includes('filteredSurahs'),
      'ComparatorSurahPicker must filter surahs by search query'
    );

    // Accessible fallback select element preserved for test suites & screen readers
    assert.ok(
      surahComparatorContent.includes('id={`select-comparator-surah-${index}`}'),
      'Preserve id="select-comparator-surah-${index}" for contract testing and screen readers'
    );
  });

  test('4. SurahComparator quick presets use central DropdownMenu with grouped categories', () => {
    // DropdownMenu imported
    assert.ok(
      surahComparatorContent.includes("import { DropdownMenu } from './overlay/DropdownMenu'") ||
      surahComparatorContent.includes("from './overlay/DropdownMenu'"),
      'SurahComparator must import central DropdownMenu'
    );

    // ComparatorPresetsDropdown exists
    assert.ok(
      surahComparatorContent.includes('ComparatorPresetsDropdown'),
      'SurahComparator must render ComparatorPresetsDropdown'
    );

    // Presets classified by size (2, 3, 4, 5, 7)
    assert.ok(
      surahComparatorContent.includes('مقارنات ثنائية') &&
      surahComparatorContent.includes('مقارنات ثلاثية') &&
      surahComparatorContent.includes('مقارنات رباعية') &&
      surahComparatorContent.includes('مقارنات خماسية') &&
      surahComparatorContent.includes('مقارنات موسعة'),
      'Presets must be categorized into 2, 3, 4, 5, and 7 surah groups'
    );

    // Quick preset buttons retained alongside dropdown
    assert.ok(
      surahComparatorContent.includes('setPreset([1, 114])') &&
      surahComparatorContent.includes('setPreset([2, 3])'),
      'Quick shortcut preset buttons must be retained'
    );
  });

  test('5. SurahComparator MathTooltip integrations are preserved', () => {
    assert.ok(
      surahComparatorContent.includes('metricId="cosineSimilarity"'),
      'SurahComparator must keep cosineSimilarity MathTooltip'
    );
    assert.ok(
      surahComparatorContent.includes('metricId="pairwiseAverageSimilarity"'),
      'SurahComparator must keep pairwiseAverageSimilarity MathTooltip'
    );
    assert.ok(
      surahComparatorContent.includes("metricId: 'ttr'"),
      'SurahComparator must keep ttr MathTooltip definition'
    );
    assert.ok(
      surahComparatorContent.includes('<MathTooltip metricId={m.metricId}'),
      'SurahComparator must dynamically render summary metrics MathTooltips'
    );
  });
});
