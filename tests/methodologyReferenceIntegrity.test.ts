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

  test('2. Every room/tool entry implements all 13 academic sections plus isolated implementation inventory', () => {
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
      assert.ok(spec.implementationDetails.components.length >= 1, `${spec.id}: missing developer inventory components`);
      assert.ok(
        spec.implementationDetails.enginesAndUtils.length > 0 || spec.implementationDetails.dataFiles.length > 0,
        `${spec.id}: missing developer inventory engines/data`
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

  test('4. Every code, data, engine, component, and test file reference in developer inventory exists on disk', () => {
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

  test('6. Search catalog helper supports Arabic diacritic-insensitive lookup and excludes developer paths', () => {
    const res1 = searchMethodologyCatalog('واو العطف');
    assert.ok(res1.some((i) => i.doc.id === 'statistical-standards-methodology'));

    const res2 = searchMethodologyCatalog('جينسن');
    assert.ok(res2.some((i) => i.doc.id === 'room-similarity'));

    const res3 = searchMethodologyCatalog('الشرطة المائلة');
    assert.ok(res3.some((i) => i.doc.id === 'unified-search-methodology'));

    const devLeak = searchMethodologyCatalog('UnifiedQuranSearchEngine');
    assert.equal(devLeak.length, 0, 'Academic catalog search must NOT index developer class/file names');

    const fileLeak = searchMethodologyCatalog('statisticalStandards.ts');
    assert.equal(fileLeak.length, 0, 'Academic catalog search must NOT index .ts filenames');
  });

  test('7. Standalone page wiring, Heritage Editorial Zero-Pill compliance, and academic/developer isolation', () => {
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
    assert.ok(
      pageSrc.includes("useState<ReferenceViewMode>('academic')"),
      'Default reference mode must strictly be academic researcher UI'
    );
    assert.ok(
      pageSrc.includes("viewMode === 'developer'"),
      'Developer technical appendix must be strictly gated behind explicit developer viewMode'
    );
  });

  test('8. Strict Academic Prose Purity Audit: zero code files, identifiers, backticks, or software jargon in researcher fields', () => {
    const forbiddenPatterns: { label: string; regex: RegExp }[] = [
      { label: 'file extension', regex: /\.(ts|tsx|js|cjs|jsx|json|md)\b/i },
      { label: 'source path', regex: /(?:^|[\s(])(src|tests|scripts)\//i },
      { label: 'backtick formatting', regex: /`/ },
      {
        label: 'software/code identifier',
        regex: /\b(localStorage|UTF-16|Web Worker|Worker|npm|tsc|React|Vite|JSON|Tailwind|activeProfile|tokenizationStrategy|getEffectiveSurahsAndStats|UnifiedQuranSearchEngine|parseSearchQuery|orthographicNormalizer|mushafRasmMatcher|TextUthmani|plainCounts|mushaf_rasm|waw_conjunction|morphological_clitics|isDetachedPrefix|hasIndependentBasmalah|totalAnalyticalUnits|validateMappingChain|offsetMapping|isOutlierTestEligible|Unicode)\b/i,
      },
      {
        label: 'internal profile/code abbreviation',
        regex: /\b(L[1-5]|C0[12]|U\+|N_active|V_surah|A_surah|CumPct|Happy\/Hapax)\b/,
      },
    ];

    const violations: string[] = [];

    const checkValue = (value: unknown, trail: string) => {
      if (typeof value === 'string') {
        for (const { label, regex } of forbiddenPatterns) {
          const match = value.match(regex);
          if (match) {
            violations.push(`${trail} -> [${label}: "${match[0]}"] in "${value.slice(0, 120)}..."`);
          }
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((item, idx) => checkValue(item, `${trail}[${idx}]`));
        return;
      }
      if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) {
          // Skip purely internal/developer-quarantined metadata fields
          if (
            k === 'id' ||
            k === 'tabId' ||
            k === 'relatedIds' ||
            k === 'version' ||
            k === 'lastUpdated' ||
            k === 'status' ||
            k === 'codeRefs' ||
            k === 'testFiles' ||
            k === 'implementationDetails' ||
            k === 'group'
          ) {
            continue;
          }
          checkValue(v, `${trail}.${k}`);
        }
      }
    };

    checkValue(METHODOLOGY_MANUAL_SYNC_INFO, 'METHODOLOGY_MANUAL_SYNC_INFO');
    checkValue(CONCEPT_CHAPTERS, 'CONCEPT_CHAPTERS');
    checkValue(TOOL_METHODOLOGY_SPECS, 'TOOL_METHODOLOGY_SPECS');

    assert.equal(
      violations.length,
      0,
      `Found ${violations.length} developer/code leakage violations in academic researcher prose:\n${violations.slice(0, 25).join('\n')}`
    );
  });

  test('9. Phase 2 audit fields: every room spec defines separated data sources, classified thresholds, and valid divergence records', () => {
    const allowedThresholdClasses = new Set([
      'بياني مُستخرج',
      'اختيار برمجي',
      'افتراض منهجي',
      'قرار يدوي أو تجريبي',
      'ثابت رياضي',
    ]);

    for (const spec of TOOL_METHODOLOGY_SPECS) {
      assert.ok(spec.dataSourceSeparation, `${spec.id}: missing dataSourceSeparation`);
      assert.ok(spec.dataSourceSeparation.quranText.trim().length > 10, `${spec.id}: missing quranText source`);
      assert.ok(spec.dataSourceSeparation.preDerivedStats.trim().length > 10, `${spec.id}: missing preDerivedStats source`);
      assert.ok(spec.dataSourceSeparation.lookupAndFallbacks.trim().length > 10, `${spec.id}: missing lookupAndFallbacks source`);

      assert.ok(
        spec.thresholdRegistry && spec.thresholdRegistry.length >= 1,
        `${spec.id}: missing thresholdRegistry items`
      );
      for (const t of spec.thresholdRegistry) {
        assert.ok(t.name.trim().length > 0, `${spec.id}: empty threshold name`);
        assert.ok(t.value.trim().length > 0, `${spec.id}: empty threshold value`);
        assert.ok(
          allowedThresholdClasses.has(t.classification),
          `${spec.id}: invalid threshold classification "${t.classification}"`
        );
        assert.ok(t.scope.trim().length > 0, `${spec.id}: empty threshold scope`);
        assert.ok(t.impact.trim().length > 0, `${spec.id}: empty threshold impact`);
      }

      if (spec.contradictionsAndDivergences) {
        for (const d of spec.contradictionsAndDivergences) {
          assert.ok(d.documentedClaim.trim().length > 5, `${spec.id}: empty divergence documentedClaim`);
          assert.ok(d.actualBehavior.trim().length > 5, `${spec.id}: empty divergence actualBehavior`);
          assert.ok(d.cause.trim().length > 5, `${spec.id}: empty divergence cause`);
          assert.ok(d.unresolvedDecision.trim().length > 5, `${spec.id}: empty divergence unresolvedDecision`);
        }
      }
    }
  });
});

