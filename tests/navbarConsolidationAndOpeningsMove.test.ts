import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Openings Lab Organizational Placement & Top Navbar Tool Consolidation', () => {
  const rootDir = process.cwd();
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const catalogSrc = fs.readFileSync(path.resolve(rootDir, 'src/data/labCatalog.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');
  const typesSrc = fs.readFileSync(path.resolve(rootDir, 'src/types.ts'), 'utf8');

  test('1. openings-families is placed strictly once under اللسانيات والإيقاع (no duplicate in التشابه والتنقيب)', () => {
    assert.ok(navbarSrc.includes('LAB_GROUPS'), 'Navbar must import and consume centralized LAB_GROUPS');
    assert.ok(navbarSrc.includes('const navGroups = LAB_GROUPS;'), 'Navbar must bind navGroups to LAB_GROUPS');

    const linguisticsStart = catalogSrc.indexOf("id: 'linguistics'");
    const similarityStart = catalogSrc.indexOf("id: 'similarity'");
    assert.ok(linguisticsStart !== -1 && similarityStart !== -1 && linguisticsStart < similarityStart);

    const linguisticsBlock = catalogSrc.slice(linguisticsStart, similarityStart);
    const similarityBlock = catalogSrc.slice(similarityStart, catalogSrc.indexOf('],', similarityStart + 200));

    assert.ok(
      linguisticsBlock.includes("label: 'اللسانيات والإيقاع'") && linguisticsBlock.includes("id: 'openings-families'"),
      'openings-families must be inside اللسانيات والإيقاع navGroup'
    );
    assert.equal(
      similarityBlock.includes('openings-families'),
      false,
      'openings-families must NOT appear in التشابه والتنقيب'
    );

    const catalogMatches = catalogSrc.match(/id:\s*'openings-families'/g) || [];
    assert.equal(catalogMatches.length, 1, 'openings-families must be registered exactly once in LAB_GROUPS');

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
    const lettersStart = catalogSrc.indexOf("id: 'letters'");
    assert.ok(lettersStart !== -1 && lettersStart < linguisticsStart);
    const lettersBlock = catalogSrc.slice(lettersStart, linguisticsStart);
    assert.equal(lettersBlock.includes('letters-phonetics'), false, 'letters-phonetics must NOT appear in الحروف والتشكيل');
    assert.ok(linguisticsBlock.includes("id: 'letters-phonetics'"), 'letters-phonetics must appear inside اللسانيات والإيقاع');
    const phoneticsMatches = catalogSrc.match(/id:\s*'letters-phonetics'/g) || [];
    assert.equal(phoneticsMatches.length, 1, 'letters-phonetics must be registered exactly once in LAB_GROUPS');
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
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideButton.tsx'),
      path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx'),
    ]);

    const allComponentFiles = walk(componentsDir);
    for (const filePath of allComponentFiles) {
      const src = fs.readFileSync(filePath, 'utf8');
      const rel = path.relative(rootDir, filePath);
      assert.equal(src.includes('openQuery('), false, `openQuery() call found in ${rel}`);
      assert.equal(src.includes('useQueryDrawer'), false, `useQueryDrawer reference found in ${rel}`);
      assert.equal(src.includes('الاستعلامات'), false, `الاستعلامات button/label found in ${rel}`);
      assert.equal(src.includes('<SectionHelpButton'), false, `Local <SectionHelpButton found in ${rel}`);
      if (allowedFiles.has(filePath)) continue;
      assert.equal(src.includes('<ToolGuideButton'), false, `Local <ToolGuideButton found in ${rel}`);
      assert.equal(src.includes('openGuide('), false, `Local openGuide() call found in ${rel}`);
    }
  });

  test('3. Top Navbar hosts Tool Guide control beside Appearance (Zoom) and Theme Toggle without Queries', () => {
    assert.ok(navbarSrc.includes('<ToolGuideButton'), 'Navbar must expose ToolGuideButton');
    assert.ok(navbarSrc.includes('openGuide(activeTab)'), 'Navbar overflow menu must open ToolGuide via openGuide');
    assert.ok(navbarSrc.includes('دليل الأداة'), 'Navbar must expose دليل الأداة');
    assert.equal(navbarSrc.includes('openQuery'), false, 'Navbar must not call openQuery');
    assert.equal(navbarSrc.includes('الاستعلامات'), false, 'Navbar must not expose الاستعلامات');
  });

  test('4. QueryDrawer artifacts are completely deleted and ToolGuide components stay intact and independent', () => {
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/components/QueryDrawer.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/context/QueryDrawerContext.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/components/SectionHelpModal.tsx')), false);
    assert.equal(fs.existsSync(path.resolve(rootDir, 'src/data/sectionGuides.ts')), false);

    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/context/ToolGuideContext.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/ToolGuideButton.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx')));
    assert.ok(fs.existsSync(path.resolve(rootDir, 'src/components/toolGuide/AdvancedGuideView.tsx')));
  });
});
