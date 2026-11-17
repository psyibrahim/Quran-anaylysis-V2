import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MATH_METRICS } from '../src/data/mathExplanations';

describe('Surah Explorer Statistical Definitions & Backdrop Close Isolation', () => {
  const rootDir = process.cwd();
  const read = (relPath: string) => fs.readFileSync(path.resolve(rootDir, relPath), 'utf8');

  test('1. All 25 MATH_METRICS definitions include literal statisticalQuestion, meaning, howCalculated, and range', () => {
    const entries = Object.entries(MATH_METRICS);
    assert.equal(entries.length, 25, 'All 25 statistical metrics must be defined in MATH_METRICS');

    for (const [key, metric] of entries) {
      assert.equal(metric.id, key, `Metric ${key} must have matching id`);
      assert.ok(metric.name.trim().length > 0, `Metric ${key} must have a non-empty Arabic name`);
      assert.ok(
        metric.statisticalQuestion && metric.statisticalQuestion.trim().length > 15,
        `Metric ${key} must have a detailed statisticalQuestion`
      );
      assert.ok(
        metric.statisticalQuestion.includes('؟'),
        `Metric ${key} statisticalQuestion must be phrased as an explicit Arabic question ending with ؟`
      );
      assert.ok(metric.meaning.trim().length > 15, `Metric ${key} must have non-empty meaning`);
      assert.ok(metric.howCalculated.trim().length > 15, `Metric ${key} must have non-empty howCalculated`);
      assert.ok(
        metric.range && metric.range.trim().length > 0,
        `Metric ${key} must specify unit/range clarity`
      );
    }
  });

  test('2. Every statistical metric accurately reflects its exact engine calculation & unit', () => {
    // SurahExplorer & SurahCard core metrics
    assert.ok(MATH_METRICS.ttr.statisticalQuestion.includes('التشكيل') && MATH_METRICS.ttr.statisticalQuestion.includes('همزة الوصل'));
    assert.ok(MATH_METRICS.avgAyahLengthWords.statisticalQuestion.includes('الكلمات القرآنية') && MATH_METRICS.avgAyahLengthWords.statisticalQuestion.includes('الآية الواحدة'));
    assert.ok(MATH_METRICS.totalWords.statisticalQuestion.includes('المفصولة بالمسافات') && MATH_METRICS.totalWords.statisticalQuestion.includes('الوقف'));
    assert.ok(MATH_METRICS.totalChars.statisticalQuestion.includes('وحدة حرفية') && MATH_METRICS.totalChars.statisticalQuestion.includes('المعيار الإحصائي النشط'));
    assert.ok(MATH_METRICS.totalAyahs.statisticalQuestion.includes('الآيات التوقيفية') && MATH_METRICS.totalAyahs.statisticalQuestion.includes('البسملة'));
    assert.ok(MATH_METRICS.absentLetters.statisticalQuestion.includes('28') && MATH_METRICS.absentLetters.statisticalQuestion.includes('المعيار الإحصائي النشط'));
    assert.ok(MATH_METRICS.isUniform.statisticalQuestion.includes('3.5'));
    assert.ok(MATH_METRICS.sahabaCluster.statisticalQuestion.includes('تحزيب الصحابة'));
    assert.ok(MATH_METRICS.verseLengthStdDev.statisticalQuestion.includes('الانحراف المعياري العيّني'));
    assert.ok(MATH_METRICS.uniqueWordsCount.statisticalQuestion.includes('لفظًا مختلفًا') && MATH_METRICS.uniqueWordsCount.statisticalQuestion.includes('دون احتساب التكرار'));

    // Remaining analytical metrics across the program
    assert.ok(MATH_METRICS.guiraudIndex.statisticalQuestion.includes('الجذر التربيعي'));
    assert.ok(MATH_METRICS.herdanC.statisticalQuestion.includes('لوغاريتم'));
    assert.ok(MATH_METRICS.avgWordLength.statisticalQuestion.includes('الوحدات الحرفية'));
    assert.ok(MATH_METRICS.goldenRatioConvergence.statisticalQuestion.includes('0.618'));
    assert.ok(MATH_METRICS.goldenAyahNumber.statisticalQuestion.includes('61.8%'));
    assert.ok(MATH_METRICS.cosineSimilarity.statisticalQuestion.includes('جيب تمام الزاوية'));
    assert.ok(MATH_METRICS.triAverageSimilarity.statisticalQuestion.includes('المتوسط الحسابي'));
    assert.ok(MATH_METRICS.pcaCoordinates.statisticalQuestion.includes('محورين متعامدين'));
    assert.ok(MATH_METRICS.originDistance.statisticalQuestion.includes('المسافة الإقليدية'));
    assert.ok(MATH_METRICS.letterVariance.statisticalQuestion.includes('أعلى نسبة مئوية وأدنى نسبة مئوية'));
    assert.ok(MATH_METRICS.letterDifference.statisticalQuestion.includes('السور المكية') && MATH_METRICS.letterDifference.statisticalQuestion.includes('السور المدنية'));
    assert.ok(MATH_METRICS.letterPercentage.statisticalQuestion.includes('نسبة مئوية'));
    assert.ok(MATH_METRICS.spearmanRho.statisticalQuestion.includes('سبيرمان'));
    assert.ok(MATH_METRICS.shannonEntropy.statisticalQuestion.includes('البت'));
    assert.ok(MATH_METRICS.zipfLaw.statisticalQuestion.includes('R²'));
  });

  test('3. All metricId references across components resolve to valid entries in MATH_METRICS', () => {
    const filesToCheck = [
      'src/components/SurahCard.tsx',
      'src/components/SurahExplorer.tsx',
      'src/components/SurahDetailModal.tsx',
      'src/components/SurahComparator.tsx',
      'src/components/SurahSimilarityExplorer.tsx',
      'src/components/MeccanMedinanLab.tsx',
    ];

    const referencedIds = new Set<string>();
    for (const file of filesToCheck) {
      const src = read(file);
      for (const match of src.matchAll(/metricId\s*(?:=|:)\s*["']([a-zA-Z0-9_]+)["']/g)) {
        referencedIds.add(match[1]);
      }
    }

    assert.ok(referencedIds.size > 0, 'Must detect metricId usages across components');
    for (const id of referencedIds) {
      assert.ok(
        Boolean(MATH_METRICS[id]),
        `Referenced metricId "${id}" must exist in MATH_METRICS with a statisticalQuestion`
      );
    }
  });

  test('4. SurahCard and SurahExplorer expose all card & table statistical terms via MathTooltip', () => {
    const surahCardSrc = read('src/components/SurahCard.tsx');
    const surahExplorerSrc = read('src/components/SurahExplorer.tsx');

    for (const id of ['totalAyahs', 'totalWords', 'totalChars', 'ttr', 'avgAyahLengthWords', 'absentLetters']) {
      assert.ok(
        surahCardSrc.includes(`metricId="${id}"`),
        `SurahCard must wire "${id}" to MathTooltip`
      );
    }

    for (const id of ['sahabaCluster', 'totalAyahs', 'totalWords', 'totalChars', 'ttr', 'avgAyahLengthWords', 'absentLetters', 'isUniform']) {
      assert.ok(
        surahExplorerSrc.includes(`metricId="${id}"`),
        `SurahExplorer table must wire "${id}" to MathTooltip`
      );
    }
  });

  test('5. TermExplainerModal and MathTooltip render statisticalQuestion and range while preserving layout', () => {
    const explainerSrc = read('src/components/ui/TermExplainerModal.tsx');
    const tooltipSrc = read('src/components/MathTooltip.tsx');

    assert.ok(
      explainerSrc.includes('statisticalQuestion?: string;') &&
      explainerSrc.includes('السؤال الإحصائي الذي يجيب عنه الرقم:') &&
      explainerSrc.includes('{statisticalQuestion}'),
      'TermExplainerModal must accept and render statisticalQuestion section'
    );
    assert.ok(
      explainerSrc.includes('المدى / الوحدة:') && explainerSrc.includes('{range}'),
      'TermExplainerModal must render range/unit clarity inside calculation section'
    );
    assert.ok(
      explainerSrc.includes('ماذا يعني هذا المصطلح؟') && explainerSrc.includes('كيف توصلنا إلى هذه النتيجة؟'),
      'TermExplainerModal must preserve existing sections'
    );
    assert.ok(
      tooltipSrc.includes('statisticalQuestion={metric.statisticalQuestion}') &&
      tooltipSrc.includes('range={metric.range}'),
      'MathTooltip must forward statisticalQuestion and range to TermExplainerModal'
    );
  });

  test('6. Portal overlays stop React synthetic event propagation so backdrop click never triggers parent SurahCard navigation', () => {
    const modalSrc = read('src/components/overlay/Modal.tsx');
    const modalContainerSrc = read('src/components/ui/overlay/ModalContainer.tsx');
    const drawerSrc = read('src/components/overlay/Drawer.tsx');
    const tooltipSrc = read('src/components/MathTooltip.tsx');

    // Modal portal outer wrapper must stop propagation on mousedown, click, and keydown
    const modalBackdropSection = modalSrc.slice(modalSrc.indexOf('return createPortal('));
    assert.ok(
      modalBackdropSection.includes('onMouseDown={(e) => {\n        e.stopPropagation();'),
      'Modal portal wrapper must call e.stopPropagation() onMouseDown'
    );
    assert.ok(
      modalBackdropSection.includes('onClick={(e) => {\n        e.stopPropagation();'),
      'Modal portal wrapper must call e.stopPropagation() onClick'
    );
    assert.ok(
      modalBackdropSection.includes('onKeyDown={(e) => {\n        e.stopPropagation();'),
      'Modal portal wrapper must call e.stopPropagation() onKeyDown'
    );

    // ModalContainer & Drawer portal wrappers must similarly isolate synthetic bubbling
    assert.ok(
      modalContainerSrc.includes('onMouseDown={(e) => e.stopPropagation()}') &&
      modalContainerSrc.includes('e.stopPropagation();') &&
      modalContainerSrc.includes('onKeyDown={(e) => e.stopPropagation()}'),
      'ModalContainer portal wrapper must stop event propagation'
    );
    assert.ok(
      drawerSrc.includes('onMouseDown={(e) => e.stopPropagation()}') &&
      drawerSrc.includes('e.stopPropagation();') &&
      drawerSrc.includes('onKeyDown={(e) => e.stopPropagation()}'),
      'Drawer portal wrapper must stop event propagation'
    );

    // MathTooltip trigger must also stop propagation on open
    assert.ok(
      tooltipSrc.includes('onClick={(e) => {\n            e.stopPropagation();') &&
      tooltipSrc.includes('e.stopPropagation();\n              setIsOpen(true);'),
      'MathTooltip trigger must stop propagation on click and keyboard open'
    );
  });
});
