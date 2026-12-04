import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  UI_EXPERIENCE_MODE_STORAGE_KEY,
  resolveUiExperienceMode,
  loadUiExperienceMode,
  saveUiExperienceMode,
} from '../src/utils/uiExperienceMode';

describe('UI Experience Mode Switcher & Classic Quran Reader Mode', () => {
  const rootDir = process.cwd();
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/QuranReader.tsx'), 'utf8');

  test('1. Persistence helpers resolve defaults safely and persist across simulated restarts', () => {
    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
    };

    assert.equal(resolveUiExperienceMode(null), 'default');
    assert.equal(resolveUiExperienceMode(undefined), 'default');
    assert.equal(resolveUiExperienceMode('invalid-mode'), 'default');
    assert.equal(resolveUiExperienceMode('classic-reader'), 'classic-reader');
    assert.equal(resolveUiExperienceMode('default'), 'default');

    assert.equal(loadUiExperienceMode(memoryStorage), 'default');

    saveUiExperienceMode('classic-reader', memoryStorage);
    assert.equal(store.get(UI_EXPERIENCE_MODE_STORAGE_KEY), 'classic-reader');
    assert.equal(loadUiExperienceMode(memoryStorage), 'classic-reader');

    saveUiExperienceMode('default', memoryStorage);
    assert.equal(store.get(UI_EXPERIENCE_MODE_STORAGE_KEY), 'default');
    assert.equal(loadUiExperienceMode(memoryStorage), 'default');

    // Resilient against throwing storage
    const brokenStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    assert.equal(loadUiExperienceMode(brokenStorage), 'default');
    assert.doesNotThrow(() => saveUiExperienceMode('classic-reader', brokenStorage));
  });

  test('2. App.tsx switches modes instantaneously without reload and never clears the saved preference', () => {
    assert.ok(
      appSrc.includes('loadUiExperienceMode()'),
      'App must initialize uiExperienceMode synchronously from persistent storage'
    );
    assert.ok(
      appSrc.includes('saveUiExperienceMode(nextMode)'),
      'App must persist selected mode immediately upon switching'
    );
    assert.equal(
      appSrc.includes('window.location.reload'),
      false,
      'Mode switching must be instant without reloading the application'
    );

    const cleanupBlockStart = appSrc.indexOf('const keysToRemove');
    const cleanupBlockEnd = appSrc.indexOf('keysToRemove.forEach', cleanupBlockStart);
    const cleanupBlock = appSrc.slice(cleanupBlockStart, cleanupBlockEnd);
    assert.equal(
      cleanupBlock.includes(UI_EXPERIENCE_MODE_STORAGE_KEY),
      false,
      'Startup legacy key cleanup must NOT delete uiExperienceMode preference'
    );
  });

  test('3. شرائط mode automatically shows the full classic dual toolbar and enables navigation across all labs without HomeView', () => {
    assert.ok(
      appSrc.includes("const isClassicReader = uiExperienceMode === 'classic-reader'"),
      'App must derive isClassicReader'
    );
    assert.ok(
      appSrc.includes('!isClassicReader && activeView === \'home\''),
      'App must unlock viewport and hide HomeView in شرائط mode'
    );
    assert.ok(
      navbarSrc.includes('const showDualLabBars = isClassicReader || showLabNavBars;'),
      'Navbar must automatically enable the dual lab navigation bars in شرائط mode without requiring manual activation'
    );
    assert.ok(
      navbarSrc.includes('{showDualLabBars && ('),
      'Tier 2 dual navigation bars must render whenever showDualLabBars is true'
    );
    assert.ok(
      navbarSrc.includes('{showDualLabBars && openGroupDropdown && (() => {'),
      'Group dropdown portal must work automatically in شرائط mode'
    );
    assert.ok(
      appSrc.includes('onSelectSurahForAnalysis={handleSelectSurahNumber}') &&
        appSrc.includes('onNavigateTab={handleQuickNavigate}') &&
        appSrc.includes('onCompareWith={handleCompareWith}'),
      'QuranReader and all labs must preserve full navigation and analysis callbacks in شرائط mode'
    );
    assert.ok(
      readerSrc.includes('{onSelectSurahForAnalysis &&'),
      'QuranReader supports optional onSelectSurahForAnalysis prop'
    );
  });

  const appearanceSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/AppearanceModal.tsx'), 'utf8');

  test('4. Mode switcher lives in AppearanceModal with واجهة / شرائط labels, removed from Navbar, and top-bar settings stay unified', () => {
    assert.ok(appearanceSrc.includes('واجهة'), 'AppearanceModal must label default mode as واجهة');
    assert.ok(appearanceSrc.includes('شرائط'), 'AppearanceModal must label classic-reader mode as شرائط');
    assert.ok(appearanceSrc.includes('data-ui-mode-option="default"'));
    assert.ok(appearanceSrc.includes('data-ui-mode-option="classic-reader"'));
    assert.ok(appearanceSrc.includes("onChangeUiExperienceMode('default')"));
    assert.ok(appearanceSrc.includes("onChangeUiExperienceMode('classic-reader')"));

    const modeIdx = appearanceSrc.indexOf('طريقة العرض');
    const presetsIdx = appearanceSrc.indexOf('الأحجام الجاهزة');
    const uiScaleIdx = appearanceSrc.indexOf('حجم الواجهة');
    const fontsIdx = appearanceSrc.indexOf('الخط الكبير');
    assert.ok(modeIdx !== -1 && modeIdx < presetsIdx && presetsIdx < uiScaleIdx && uiScaleIdx < fontsIdx, 'طريقة العرض must be first before appearance, UI scale, and font settings');

    assert.equal(navbarSrc.includes('data-ui-mode-option'), false, 'Navbar must not contain view mode switcher');
    assert.equal(navbarSrc.includes('handleSelectExperienceMode'), false, 'Navbar must not handle mode switching');
    assert.equal(navbarSrc.includes('الواجهة الافتراضية'), false, 'Navbar must not display old mode label');
    assert.equal(navbarSrc.includes('واجهة القارئ القديمة'), false, 'Navbar must not display old reader mode label');

    // Important top-bar tools/settings remain available in both modes (not hidden behind !isClassicReader)
    const controlsSection = navbarSrc.slice(
      navbarSrc.indexOf('End Zone (RTL Left): Unified Adaptive Single-Row Controls'),
      navbarSrc.indexOf('Tier 2: Optional Dual Navigation Bars')
    );
    assert.equal(controlsSection.includes('!isClassicReader &&'), false, 'Top-bar controls/settings must stay available in both modes');

    assert.ok(appSrc.includes('<ToolGuideModal />'), 'ToolGuideModal must remain mounted in both modes');
    assert.equal(appSrc.includes('QueryDrawer'), false, 'QueryDrawer must be completely removed from App.tsx');
    assert.ok(appSrc.includes('{isMethodologyOpen && ('), 'MethodologyReferencePage must be accessible in both modes');
  });

  test('5. No labs or analytical tools were removed from App.tsx', () => {
    for (const componentName of [
      '<HomeView',
      '<Dashboard',
      '<SurahExplorer',
      '<QuranicPositionExplorer',
      '<PrimePositionsLab',
      '<SurahComparator',
      '<LettersLab',
      '<VerseEndingsLab',
      '<LexicalRichnessLab',
      '<WordComparatorLab',
      '<OpeningsAndFamiliesLab',
      '<SimilarityClusters',
      '<MeccanMedinanLab',
      '<MushafComparisonLab',
      '<StatisticalStandardsLab',
      '<MutashabihatLab',
      '<WordFrequenciesLab',
    ]) {
      assert.ok(appSrc.includes(componentName), `App must preserve ${componentName} intact`);
    }
  });
});
