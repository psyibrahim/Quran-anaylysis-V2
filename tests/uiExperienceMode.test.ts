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

  test('3. Classic-reader mode restores authentic QuranReader experience without labs or Home lock', () => {
    assert.ok(
      appSrc.includes("const isClassicReader = uiExperienceMode === 'classic-reader'"),
      'App must derive isClassicReader'
    );
    assert.ok(
      appSrc.includes('!isClassicReader && activeView === \'home\''),
      'App must unlock viewport and hide HomeView in classic-reader mode'
    );
    assert.ok(
      appSrc.includes('(isClassicReader || visitedFamilies.has(\'quran-reader\'))'),
      'App must render existing QuranReader component in classic-reader mode'
    );
    assert.ok(
      appSrc.includes('onSelectSurahForAnalysis={isClassicReader ? undefined : handleSelectSurahNumber}'),
      'Classic-reader mode omits lab jump callbacks so QuranReader renders cleanly as a pure reader'
    );
    assert.ok(
      readerSrc.includes('{onSelectSurahForAnalysis &&'),
      'QuranReader must guard lab analysis triggers via optional onSelectSurahForAnalysis prop'
    );
  });

  test('4. Navbar exposes clear accessible mode switcher both inline and inside "المزيد" menu', () => {
    assert.ok(navbarSrc.includes('الواجهة الافتراضية'), 'Navbar must label default mode clearly');
    assert.ok(navbarSrc.includes('واجهة القارئ القديمة'), 'Navbar must label classic reader mode clearly');
    assert.ok(navbarSrc.includes('data-ui-mode-option="default"'));
    assert.ok(navbarSrc.includes('data-ui-mode-option="classic-reader"'));

    const moreMenuBlock = navbarSrc.slice(navbarSrc.indexOf('id="navbar-more-portal-dropdown"'));
    assert.ok(moreMenuBlock.includes("handleSelectExperienceMode('default')"));
    assert.ok(moreMenuBlock.includes("handleSelectExperienceMode('classic-reader')"));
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
