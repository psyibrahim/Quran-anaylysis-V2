import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CONCEPT_CHAPTERS,
  TOOL_METHODOLOGY_SPECS,
  METHODOLOGY_CATALOG,
  METHODOLOGY_MANUAL_SYNC_INFO,
  getMethodologyEntryById,
  searchMethodologyCatalog,
} from '../src/data/methodology';

function assertFilePathExists(rawRef: string, ownerId: string) {
  // Handle optional line suffix like `src/utils/foo.ts:123` if present
  const cleanPath = rawRef.split(':')[0].trim();
  const abs = path.resolve(process.cwd(), cleanPath);
  assert.ok(
    fs.existsSync(abs),
    `Referenced file path "${cleanPath}" (from "${ownerId}") does NOT exist on disk`
  );
}

describe('Methodology Reference Integrity & Completeness Contract', () => {
  test('1. Manual sync metadata and all four foundational concept chapters (أ، ب، ج، هـ) exist', () => {
    assert.ok(METHODOLOGY_MANUAL_SYNC_INFO.version.length > 0);
    assert.ok(METHODOLOGY_MANUAL_SYNC_INFO.lastUpdated.length > 0);
    assert.ok(METHODOLOGY_MANUAL_SYNC_INFO.syncNotice.includes('يدوي'));

    const codes = CONCEPT_CHAPTERS.map((c) => c.chapterCode);
    assert.deepEqual(codes, ['أ', 'ب', 'ج', 'هـ']);

    for (const ch of CONCEPT_CHAPTERS) {
      assert.ok(ch.title.trim().length > 0, `Chapter ${ch.id} must have title`);
      assert.ok(ch.blocks.length >= 3, `Chapter ${ch.id} must have multiple documented blocks`);
      for (const block of ch.blocks) {
        assert.ok(block.heading.trim().length > 0);
        assert.ok(block.paragraphs.length > 0, `Block ${block.id} must have paragraphs`);
      }
    }
  });

  test('2. Every room/tool entry implements all 14 mandatory documentation sections', () => {
    assert.ok(TOOL_METHODOLOGY_SPECS.length >= 20, 'Should document all main rooms and sub-tools');

    for (const spec of TOOL_METHODOLOGY_SPECS) {
      assert.equal(spec.chapterCode, 'د', `${spec.id} must belong to chapter د`);
      assert.ok(spec.objectiveAndResearchQuestion.trim().length > 20, `${spec.id}: missing section 1`);
      assert.ok(spec.inputDataAndSources.trim().length > 10, `${spec.id}: missing section 2`);
      assert.ok(spec.supportedReadings.trim().length > 10, `${spec.id}: missing section 3`);
      assert.ok(spec.unitOfAnalysisAndCounting.trim().length > 10, `${spec.id}: missing section 4`);
      assert.ok(spec.stepByStepMethodology.length >= 1, `${spec.id}: missing section 5`);
      assert.ok(spec.normalizationAndProcessingRules.length >= 1, `${spec.id}: missing section 6`);
      assert.ok(spec.mathematicalFormulas.narrative.trim().length > 5, `${spec.id}: missing section 7 narrative`);
      assert.ok(
        spec.mathematicalFormulas.formulas.length > 0 || Boolean(spec.mathematicalFormulas.table),
        `${spec.id}: missing section 7 formulas/table`
      );
      assert.ok(spec.groupingAndClassificationRules.length >= 1, `${spec.id}: missing section 8`);
      assert.ok(spec.exclusionsAndImpact.trim().length > 10, `${spec.id}: missing section 9`);
      assert.ok(
        spec.defaultAndOptionalSettings.settings.length > 0 || Boolean(spec.defaultAndOptionalSettings.note),
        `${spec.id}: missing section 10`
      );
      assert.ok(spec.recalculableExample.title.trim().length > 0, `${spec.id}: missing section 11 title`);
      assert.ok(spec.recalculableExample.steps.length >= 1, `${spec.id}: missing section 11 steps`);
      assert.ok(spec.recalculableExample.outputSummary.trim().length > 0, `${spec.id}: missing section 11 summary`);
      assert.ok(spec.verificationAndTests.summary.trim().length > 0, `${spec.id}: missing section 12 summary`);
      assert.ok(spec.verificationAndTests.automatedTests.length >= 1, `${spec.id}: missing section 12 automatedTests`);
      assert.ok(
        spec.verificationAndTests.linguisticOrReferenceChecks.length >= 1,
        `${spec.id}: missing section 12 linguisticOrReferenceChecks`
      );
      assert.ok(spec.limitationsAndUnresolved.length >= 1, `${spec.id}: missing section 13`);
      assert.ok(spec.implementationDetails.components.length >= 1, `${spec.id}: missing section 14 components`);
      assert.ok(
        spec.implementationDetails.enginesAndUtils.length > 0 || spec.implementationDetails.dataFiles.length > 0,
        `${spec.id}: missing section 14 engines/data`
      );
    }
  });

  test('3. All catalog IDs are unique and every relatedId resolves cleanly', () => {
    const seen = new Set<string>();
    for (const item of METHODOLOGY_CATALOG) {
      assert.ok(!seen.has(item.doc.id), `Duplicate catalog id: ${item.doc.id}`);
      seen.add(item.doc.id);
    }

    for (const item of METHODOLOGY_CATALOG) {
      for (const rel of item.doc.relatedIds) {
        assert.ok(
          getMethodologyEntryById(rel),
          `Broken relatedId "${rel}" referenced inside "${item.doc.id}"`
        );
      }
    }
  });

  test('4. Every code, data, engine, component, and test file reference exists on disk', () => {
    for (const ch of CONCEPT_CHAPTERS) {
      for (const block of ch.blocks) {
        for (const ref of block.codeRefs ?? []) {
          assertFilePathExists(ref, `${ch.id}#${block.id}`);
        }
      }
    }

    for (const spec of TOOL_METHODOLOGY_SPECS) {
      for (const p of spec.implementationDetails.components) {
        assertFilePathExists(p, `${spec.id}.components`);
      }
      for (const p of spec.implementationDetails.enginesAndUtils) {
        assertFilePathExists(p, `${spec.id}.enginesAndUtils`);
      }
      for (const p of spec.implementationDetails.dataFiles) {
        assertFilePathExists(p, `${spec.id}.dataFiles`);
      }
      for (const p of spec.verificationAndTests.testFiles) {
        assertFilePathExists(p, `${spec.id}.testFiles`);
      }
    }
  });

  test('5. Every ActiveTab in src/types.ts is covered explicitly by the methodology catalog', () => {
    const typesContent = fs.readFileSync(path.resolve(process.cwd(), 'src/types.ts'), 'utf8');
    const activeTabMatch = typesContent.match(/export type ActiveTab =([\s\S]*?);/);
    assert.ok(activeTabMatch, 'ActiveTab type must exist in src/types.ts');

    const tabs = [...activeTabMatch[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
    assert.ok(tabs.length >= 20, 'Should extract all ActiveTab literals');

    const documentedTabs = new Set(
      TOOL_METHODOLOGY_SPECS.map((t) => t.tabId).filter((x): x is string => Boolean(x))
    );
    // Secondary views consolidated inside LettersLab or SimilarityClusters whose tabId maps to parent room
    const consolidatedSubTabs: Record<string, string> = {
      'letters-comparator': 'letters-heatmap',
      'letters-extremes': 'letters-heatmap',
      'similarity-closest': 'similarity-matrix',
      'similarity-clusters': 'similarity-matrix',
    };

    for (const tab of tabs) {
      const effectiveTab = consolidatedSubTabs[tab] ?? tab;
      assert.ok(
        documentedTabs.has(effectiveTab),
        `ActiveTab "${tab}" is missing documentation coverage (checked "${effectiveTab}")`
      );
    }
  });

  test('6. Search catalog helper supports Arabic diacritic-insensitive lookup', () => {
    const res1 = searchMethodologyCatalog('واو العطف');
    assert.ok(res1.some((i) => i.doc.id === 'statistical-standards-methodology'));

    const res2 = searchMethodologyCatalog('JSD');
    assert.ok(res2.some((i) => i.doc.id === 'room-similarity'));

    const res3 = searchMethodologyCatalog('UnifiedQuranSearchEngine');
    assert.ok(res3.some((i) => i.doc.id === 'unified-search-methodology'));
  });

  test('7. Standalone page wiring and Heritage Editorial Zero-Pill design compliance', () => {
    const navbarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const pageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/methodology/MethodologyReferencePage.tsx'),
      'utf8'
    );

    assert.ok(navbarSrc.includes('onOpenMethodology'), 'Navbar brand button must trigger onOpenMethodology');
    assert.ok(appSrc.includes('<MethodologyReferencePage'), 'App must mount standalone MethodologyReferencePage');
    assert.ok(pageSrc.includes('المرجع المنهجي — بصمة السور'), 'Page must carry exact canonical Arabic title');
    assert.ok(pageSrc.includes('العودة إلى التطبيق'), 'Page must include explicit Return to App button');
    assert.ok(!pageSrc.includes('rounded-full'), 'Zero-pill rule: no rounded-full pills in MethodologyReferencePage');
  });
});
