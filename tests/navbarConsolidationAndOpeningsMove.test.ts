import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Openings Lab Organizational Placement & Top Navbar Tool Consolidation', () => {
  const rootDir = process.cwd();
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');
  const typesSrc = fs.readFileSync(path.resolve(rootDir, 'src/types.ts'), 'utf8');
  const queryContextSrc = fs.readFileSync(path.resolve(rootDir, 'src/context/QueryDrawerContext.tsx'), 'utf8');

  test('1. openings-families is placed strictly once under اللسانيات والإيقاع (no duplicate in التشابه والتنقيب)', () => {
    const linguisticsStart = navbarSrc.indexOf("id: 'linguistics'");
    const similarityStart = navbarSrc.indexOf("id: 'similarity'");
    assert.ok(linguisticsStart !== -1 && similarityStart !== -1 && linguisticsStart < similarityStart);

    const linguisticsBlock = navbarSrc.slice(linguisticsStart, similarityStart);
    const similarityBlock = navbarSrc.slice(similarityStart, navbarSrc.indexOf('],', similarityStart + 200));

    assert.ok(
      linguisticsBlock.includes("label: 'اللسانيات والإيقاع'") && linguisticsBlock.includes("id: 'openings-families'"),
      'openings-families must be inside اللسانيات والإيقاع navGroup'
    );
    assert.equal(
      similarityBlock.includes('openings-families'),
      false,
      'openings-families must NOT appear in التشابه والتنقيب'
    );

    const navbarMatches = navbarSrc.match(/id:\s*'openings-families'/g) || [];
    assert.equal(navbarMatches.length, 1, 'openings-families must be registered exactly once in Navbar');

    // Aligns ActiveTab union grouping in types.ts as well
    const lingTypesIdx = typesSrc.indexOf('// 3. اللسانيات والإيقاع القرآني');
    const simTypesIdx = typesSrc.indexOf('// 4. التشابه والتنقيب');
    assert.ok(lingTypesIdx !== -1 && simTypesIdx !== -1);
    const lingTypesSlice = typesSrc.slice(lingTypesIdx, simTypesIdx);
    assert.ok(lingTypesSlice.includes("'openings-families'"), 'openings-families must be grouped under اللسانيات in types.ts');

    // Preserves App rendering & tab label
    assert.ok(appSrc.includes("activeTab === 'openings-families'"), 'App.tsx must preserve openings-families rendering');
    assert.ok(appSrc.includes('<OpeningsAndFamiliesLab'), 'App.tsx must preserve OpeningsAndFamiliesLab');

    // letters-phonetics must appear strictly once under linguistics (اللسانيات والإيقاع) and NOT under letters (الحروف والتشكيل)
    const lettersStart = navbarSrc.indexOf("id: 'letters'");
    assert.ok(lettersStart !== -1 && lettersStart < linguisticsStart);
    const lettersBlock = navbarSrc.slice(lettersStart, linguisticsStart);
    assert.equal(lettersBlock.includes('letters-phonetics'), false, 'letters-phonetics must NOT appear in الحروف والتشكيل');
    assert.ok(linguisticsBlock.includes("id: 'letters-phonetics'"), 'letters-phonetics must appear inside اللسانيات والإيقاع');
    const phoneticsMatches = navbarSrc.match(/id:\s*'letters-phonetics'/g) || [];
    assert.equal(phoneticsMatches.length, 1, 'letters-phonetics must be registered exactly once in Navbar');
    assert.ok(lingTypesSlice.includes("'letters-phonetics'"), 'letters-phonetics must be grouped under اللسانيات in types.ts');
  });

  test('2. No lab component renders local ToolGuideButton, SectionHelpButton, openGuide, or openQuery', () => {
    const componentsDir = path.resolve(rootDir, 'src/components');
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          files.push(...walk(full));
        } else if (e.isFile() && (e.name.endsWith('.tsx') || e.name.endsWith('.ts'))) {
          files.push(full);
        }
      }
      return files;
    };

    const allowedFiles = new Set([
      path.resolve(rootDir, 'src/components/Navbar.tsx'),
      path.resolve(rootDir, 'src/components/QueryDrawer.tsx'),
      path.resolve(rootDir, 'src/components/SectionHelpModal.tsx'),
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideButton.tsx'),
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx'),
    ]);

    const allComponentFiles = walk(componentsDir);
    for (const filePath of allComponentFiles) {
      if (allowedFiles.has(filePath)) continue;
      const src = fs.readFileSync(filePath, 'utf8');
      const rel = path.relative(rootDir, filePath);
      assert.equal(src.includes('<ToolGuideButton'), false, `Local <ToolGuideButton found in ${rel}`);
      assert.equal(src.includes('<SectionHelpButton'), false, `Local <SectionHelpButton found in ${rel}`);
      assert.equal(src.includes('openGuide('), false, `Local openGuide() call found in ${rel}`);
      assert.equal(src.includes('openQuery('), false, `Local openQuery() call found in ${rel}`);
    }
  });

  test('3. Top Navbar hosts unified Queries and Tool Guide controls beside Appearance (Zoom) and Theme Toggle', () => {
    // Desktop zone
    const desktopIdx = navbarSrc.indexOf('DESKTOP & TABLET CONTROLS');
    const mobileBarIdx = navbarSrc.indexOf('MOBILE TOP BAR CONTROLS');
    assert.ok(desktopIdx !== -1 && mobileBarIdx !== -1);
    const desktopSlice = navbarSrc.slice(desktopIdx, mobileBarIdx);

    const appearancePos = desktopSlice.indexOf('openAppearanceSettings');
    const queriesPos = desktopSlice.indexOf('openQuery(activeTab)');
    const guidePos = desktopSlice.indexOf('<ToolGuideButton');
    const themePos = desktopSlice.indexOf('toggleTheme');

    assert.ok(appearancePos !== -1 && queriesPos !== -1 && guidePos !== -1 && themePos !== -1);
    assert.ok(
      appearancePos < queriesPos && queriesPos < guidePos && guidePos < themePos,
      'Desktop controls must place Queries & Tool Guide cleanly beside Appearance/Zoom and Night Mode'
    );
    assert.ok(desktopSlice.includes('الاستعلامات'), 'Desktop Navbar must expose الاستعلامات');
    assert.ok(desktopSlice.includes('دليل الأداة'), 'Desktop Navbar must expose دليل الأداة');

    // Mobile quick toolbar & mobile drawer
    const mobileToolbarIdx = navbarSrc.indexOf('MOBILE SECONDARY QUICK TOOLBAR');
    const navTier2Idx = navbarSrc.indexOf('Tier 2: Primary Hierarchical Navigation Bar');
    const mobileToolbarSlice = navbarSrc.slice(mobileToolbarIdx, navTier2Idx);
    assert.ok(mobileToolbarSlice.includes('openQuery(activeTab)'), 'Mobile toolbar must expose Queries button');
    assert.ok(mobileToolbarSlice.includes('<ToolGuideButton'), 'Mobile toolbar must expose ToolGuideButton');

    const mobileDrawerIdx = navbarSrc.indexOf('Mobile Navigation Drawer');
    const mobileDrawerSlice = navbarSrc.slice(mobileDrawerIdx);
    assert.ok(mobileDrawerSlice.includes('openQuery(activeTab)'), 'Mobile drawer must open QueryDrawer via openQuery');
    assert.ok(mobileDrawerSlice.includes('openGuide(activeTab)'), 'Mobile drawer must open ToolGuide via openGuide');
    assert.equal(
      mobileDrawerSlice.includes("getElementById('tool-guide-modal-btn')"),
      false,
      'Broken getElementById fallback must be removed from Mobile drawer'
    );
  });

  test('4. QueryDrawerContext resolves every ActiveTab cleanly and underlying modal/drawer components stay intact', () => {
    const activeTabMatch = typesSrc.match(/export type ActiveTab =([\s\S]*?);/);
    assert.ok(activeTabMatch);
    const tabs = [...activeTabMatch[1].matchAll(/'([a-z0-9-]+)'/g)].map(m => m[1]);

    const sectionGuidesSrc = fs.readFileSync(path.resolve(rootDir, 'src/data/sectionGuides.ts'), 'utf8');
    for (const tab of tabs) {
      const hasDirectGuide = sectionGuidesSrc.includes(`'${tab}': {`);
      const hasAlias = queryContextSrc.includes(`'${tab}':`);
      assert.ok(
        hasDirectGuide || hasAlias,
        `ActiveTab "${tab}" must resolve directly or via GUIDE_ALIASES in QueryDrawerContext.tsx`
      );
    }

    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/QueryDrawer.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/SectionHelpModal.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/AdvancedGuideView.tsx')));
  });
});
