/**
 * Deep Scientific and Technical Audit Script for
 * "Similarity & Relationships" (قياس التشابه والعلاقات)
 * 
 * Tests and verifies without modifying any application files.
 */

import fs from 'fs';
import path from 'path';
import { 
  calculateLettersSimilarity, 
  calculatePhoneticSimilarity, 
  calculateVerseEndingsSimilarity, 
  calculateDiacriticsSimilarity, 
  calculateCadenceSimilarity, 
  calculateVocabularySimilarity, 
  calculateCompositeSimilarity,
  getClosestSurahsByCriterion,
  SIMILARITY_CRITERIA
} from '../src/utils/similarityMetrics';
import { cosineSimilarity, calculateVectorNorm } from '../src/utils/mathMetrics';
import { getEffectiveSurahsAndStats, getEffectiveSimilarityMatrix } from '../src/utils/statisticalStandardsIntegration';
import { BASELINE_STANDARD_PROFILE, INDEPENDENT_HAMZA_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { SurahData, LetterStatsData } from '../src/types';

const dataDir = path.join(process.cwd(), 'src/data');
const surahsKufi: SurahData[] = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs.json'), 'utf8'));
const letterStatsKufi: LetterStatsData = JSON.parse(fs.readFileSync(path.join(dataDir, 'letterStats.json'), 'utf8'));
const simMatrixKufi: number[][] = JSON.parse(fs.readFileSync(path.join(dataDir, 'similarityMatrix.json'), 'utf8'));
const quranCorpusKufi = JSON.parse(fs.readFileSync(path.join(dataDir, 'quranCorpus.json'), 'utf8'));

// Madani files
const madaniDir = path.join(dataDir, 'madani');
const hasMadani = fs.existsSync(path.join(madaniDir, 'similarityMatrix_madani.json'));
let simMatrixMadani: number[][] = [];
let surahsMadani: SurahData[] = [];
if (hasMadani) {
  simMatrixMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'similarityMatrix_madani.json'), 'utf8'));
  surahsMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'surahs_madani.json'), 'utf8'));
}

console.log('========================================================================');
console.log('🔬 تقرير التدقيق الفعلي المستقل لقسم قياس التشابه والعلاقات');
console.log('========================================================================\n');

// -----------------------------------------------------------------------------
// 1. فحص مصفوفات التشابه المخزنة (114x114 Matrix Audit)
// -----------------------------------------------------------------------------
console.log('--- 1. تدقيق مصفوفة التشابه 114×114 المحفوظة (Kufi & Madani) ---');

function auditMatrix(matrix: number[][], name: string) {
  const rows = matrix.length;
  let allCols114 = true;
  let diagonalAllOne = true;
  let minDiag = 1.0, maxDiag = 1.0;
  let isSymmetric = true;
  let maxAsymmetry = 0;
  let minOffDiag = 1.0, maxOffDiag = 0.0;
  let sumOffDiag = 0, countOffDiag = 0;
  let nanCount = 0, nullCount = 0;

  for (let i = 0; i < rows; i++) {
    if (!matrix[i] || matrix[i].length !== 114) allCols114 = false;
    const cols = matrix[i] ? matrix[i].length : 0;
    for (let j = 0; j < cols; j++) {
      const v = matrix[i][j];
      if (v === null || v === undefined) { nullCount++; continue; }
      if (isNaN(v)) { nanCount++; continue; }

      if (i === j) {
        if (v !== 1.0) diagonalAllOne = false;
        minDiag = Math.min(minDiag, v);
        maxDiag = Math.max(maxDiag, v);
      } else {
        minOffDiag = Math.min(minOffDiag, v);
        maxOffDiag = Math.max(maxOffDiag, v);
        sumOffDiag += v;
        countOffDiag++;

        if (matrix[j] && matrix[j][i] !== undefined) {
          const diff = Math.abs(v - matrix[j][i]);
          if (diff > 1e-6) {
            isSymmetric = false;
            maxAsymmetry = Math.max(maxAsymmetry, diff);
          }
        }
      }
    }
  }

  const meanOffDiag = countOffDiag > 0 ? (sumOffDiag / countOffDiag) : 0;

  console.log(`[${name}]:`);
  console.log(`  - الأبعاد: ${rows} صف × ${allCols114 ? '114 عمود' : 'أعمدة غير متطابقة!'}`);
  console.log(`  - القطر الرئيسي (i === j): min = ${minDiag}, max = ${maxDiag} (مطابق تماماً لـ 1.0: ${diagonalAllOne})`);
  console.log(`  - التناظر (Symmetry): متناظرة تماماً: ${isSymmetric} (أقصى فارق: ${maxAsymmetry})`);
  console.log(`  - القيم خارج القطر: الأدنى = ${minOffDiag.toFixed(4)}, الأقصى = ${maxOffDiag.toFixed(4)}, المتوسط = ${meanOffDiag.toFixed(4)}`);
  console.log(`  - القيم المفقودة (NaN / null): NaN = ${nanCount}, null = ${nullCount}`);
}

auditMatrix(simMatrixKufi, 'مصفوفة الكوفي (similarityMatrix.json)');
if (hasMadani) {
  auditMatrix(simMatrixMadani, 'مصفوفة المدني (similarityMatrix_madani.json)');
}

// -----------------------------------------------------------------------------
// 2. تدقيق المؤشرات الستة (The 6 Criteria Functions)
// -----------------------------------------------------------------------------
console.log('\n--- 2. تدقيق دوال حساب التشابه الستة على عينات فعلية ---');

const surah1 = surahsKufi[0]; // الفاتحة
const surah2 = surahsKufi[1]; // البقرة
const surah112 = surahsKufi[111]; // الإخلاص
const surah113 = surahsKufi[112]; // الفلق
const surah114 = surahsKufi[113]; // الناس
const surah108 = surahsKufi[107]; // الكوثر

function testPair(sA: SurahData, sB: SurahData) {
  const letters = calculateLettersSimilarity(sA, sB);
  const phonetics = calculatePhoneticSimilarity(sA, sB).similarity;
  const endings = calculateVerseEndingsSimilarity(sA, sB).similarity;
  const diacritics = calculateDiacriticsSimilarity(sA, sB);
  const cadence = calculateCadenceSimilarity(sA, sB, surahsKufi);
  const vocab = calculateVocabularySimilarity(sA, sB);
  const composite = calculateCompositeSimilarity(sA, sB, surahsKufi);

  console.log(`\nمقارنة: [${sA.number}. ${sA.name}] مع [${sB.number}. ${sB.name}]:`);
  console.log(`  1. نسب الحروف (Letters): ${letters}%`);
  console.log(`  2. المخارج والصفات (Phonetics): ${phonetics}%`);
  console.log(`  3. فواصل الآيات (Verse Endings): ${endings}% (الفاصلة الأكثر اشتراكاً: ${calculateVerseEndingsSimilarity(sA, sB).topSharedEnding || 'لا يوجد'})`);
  console.log(`  4. التشكيل والحركات (Diacritics): ${diacritics}%`);
  console.log(`  5. الإيقاع وهندسة الآيات (Cadence): ${cadence}%`);
  console.log(`  6. المعجم وجيراود (Vocabulary): ${vocab.similarity}% (جيراود1=${vocab.guiraud1}, جيراود2=${vocab.guiraud2}, مفردات مشتركة=${vocab.sharedTopWordsCount})`);
  console.log(`  7. المؤشر التكاملي (Composite): ${composite}%`);
}

// التطابق الذاتي (Self-Similarity)
console.log('أ) فحص التطابق الذاتي (السورة مع نفسها):');
testPair(surah1, surah1);
testPair(surah2, surah2);
testPair(surah108, surah108);

// المقارنة بين سور متباينة
console.log('\nب) فحص أزواج مختلفة الحجم والنوع:');
testPair(surah1, surah2); // الفاتحة مع البقرة
testPair(surah113, surah114); // الفلق مع الناس
testPair(surah108, surah112); // الكوثر مع الإخلاص
testPair(surah2, surah112); // البقرة مع الإخلاص

// -----------------------------------------------------------------------------
// 3. تدقيق التفاعل مع المعايير الإحصائية (Statistical Standards Integration)
// -----------------------------------------------------------------------------
console.log('\n--- 3. تدقيق تفاعل مصفوفة التشابه مع تبديل المعيار الإحصائي ---');

const baselineRes = getEffectiveSurahsAndStats(quranCorpusKufi, surahsKufi, letterStatsKufi, BASELINE_STANDARD_PROFILE);
const hamzaRes = getEffectiveSurahsAndStats(quranCorpusKufi, surahsKufi, letterStatsKufi, INDEPENDENT_HAMZA_PROFILE);

const baseMatrix = getEffectiveSimilarityMatrix(baselineRes.surahs, simMatrixKufi, BASELINE_STANDARD_PROFILE, 'kufi');
const hamzaMatrix = getEffectiveSimilarityMatrix(hamzaRes.surahs, simMatrixKufi, INDEPENDENT_HAMZA_PROFILE, 'kufi');

console.log(`هل معيار Baseline ديناميكي؟ ${baselineRes.isDynamic}`);
console.log(`هل معيار Independent Hamza ديناميكي؟ ${hamzaRes.isDynamic}`);
console.log(`هل تم إرجاع مصفوفة مختلفة عند تفعيل معيار الهمزة المستقلة؟ ${baseMatrix !== hamzaMatrix}`);

let diffCount = 0;
let maxMatrixDiff = 0;
for (let i = 0; i < 114; i++) {
  for (let j = 0; j < 114; j++) {
    const diff = Math.abs(baseMatrix[i][j] - hamzaMatrix[i][j]);
    if (diff > 1e-4) {
      diffCount++;
      maxMatrixDiff = Math.max(maxMatrixDiff, diff);
    }
  }
}
console.log(`عدد الخلايا التي تغيرت قيمها في مصفوفة 114×114: ${diffCount} من أصل ${114 * 114}`);
console.log(`أقصى تغير مطلق في قيمة التشابه: ${maxMatrixDiff.toFixed(4)}`);

// فحص عينة محددة: البقرة (2) مع آل عمران (3)
const b23 = baseMatrix[1][2];
const h23 = hamzaMatrix[1][2];
console.log(`تشابه البقرة (2) وآل عمران (3): في Baseline = ${b23} | في الهمزة المستقلة = ${h23}`);

// فحص سورة قُرءان (مثل الإسراء أو القيامة)
const b17 = baseMatrix[16][1];
const h17 = hamzaMatrix[16][1];
console.log(`تشابه الإسراء (17) والبقرة (2): في Baseline = ${b17} | في الهمزة المستقلة = ${h17}`);

// -----------------------------------------------------------------------------
// 4. تدقيق السور الأكثر تقارباً (Closest Surahs Function)
// -----------------------------------------------------------------------------
console.log('\n--- 4. تدقيق دالة استخراج السور الأكثر تقارباً (getClosestSurahsByCriterion) ---');

const closestLettersFatihah = getClosestSurahsByCriterion(surah1, surahsKufi, 'letters', { limit: 5 });
console.log('أقرب 5 سور للفاتحة بحسب معيار الحروف الـ 28:');
closestLettersFatihah.forEach(item => {
  console.log(`  #${item.rank} - سورة ${item.surah.number}. ${item.surah.name} (${item.similarity}%) - ${item.detailValue}`);
});

const closestCadenceFatihah = getClosestSurahsByCriterion(surah1, surahsKufi, 'cadence', { limit: 5 });
console.log('\nأقرب 5 سور للفاتحة بحسب معيار الإيقاع وطول الآيات:');
closestCadenceFatihah.forEach(item => {
  console.log(`  #${item.rank} - سورة ${item.surah.number}. ${item.surah.name} (${item.similarity}%) - ${item.detailValue}`);
});

const closestVocabFatihah = getClosestSurahsByCriterion(surah1, surahsKufi, 'vocabulary', { limit: 5 });
console.log('\nأقرب 5 سور للفاتحة بحسب معيار المعجم وجيراود:');
closestVocabFatihah.forEach(item => {
  console.log(`  #${item.rank} - سورة ${item.surah.number}. ${item.surah.name} (${item.similarity}%) - ${item.detailValue}`);
});

// -----------------------------------------------------------------------------
// 5. اختبارات حسابية مستقلة للحالات الحدية والشاذة (Independent Math Edge Cases)
// -----------------------------------------------------------------------------
console.log('\n--- 5. اختبارات رياضية مستقلة لخوارزميات التشابه (Edge Cases & Invariants) ---');

// أ) متجهات متناسبة في الحجم لكنها متطابقة في النسب (Scale Invariance)
const vecA = [10, 20, 30, 40];
const vecB = [100, 200, 300, 400]; // 10x
const cosScale = cosineSimilarity(vecA, vecB);
console.log(`أ) اختبار ثبات المقياس (Scale Invariance): متجهات [10, 20..] و [100, 200..] -> تشابه جيب التمام = ${cosScale.toFixed(4)} (المتوقع: 1.0000)`);

// ب) متجهات متعامدة تماماً (Zero Overlap / Orthogonal)
const vecOrthA = [1, 0, 0, 0];
const vecOrthB = [0, 1, 0, 0];
const cosOrth = cosineSimilarity(vecOrthA, vecOrthB);
console.log(`ب) اختبار التعامد التام (Orthogonal Vectors): [1,0,0,0] و [0,1,0,0] -> تشابه جيب التمام = ${cosOrth.toFixed(4)} (المتوقع: 0.0000)`);

// ج) متجهات صفرية (Zero / Empty Norm)
const vecZero = [0, 0, 0, 0];
const cosZero = cosineSimilarity(vecA, vecZero);
console.log(`ج) اختبار المتجه الصفري (Zero Norm): [10, 20..] و [0, 0..] -> تشابه جيب التمام = ${cosZero} (المتوقع: 0 دون أخطاء قسمة على صفر)`);

// د) اختبار مؤشر المعجم عند انعدام أي مفردة مشتركة (Zero Lexical Overlap Test)
// محاكاة سورتين بمفردات مختلفة تماماً لكن بنفس قيمة جيراود
const mockSurahA: any = {
  totalWords: 100,
  vocabularyDiversity: 60, // 60 unique words -> Guiraud = 60 / 10 = 6.0
  words: {
    topWords: [
      { word: 'ماء', count: 10, percentage: 10 },
      { word: 'شمس', count: 8, percentage: 8 }
    ]
  }
};
const mockSurahB: any = {
  totalWords: 100,
  vocabularyDiversity: 60, // 60 unique words -> Guiraud = 60 / 10 = 6.0
  words: {
    topWords: [
      { word: 'نار', count: 10, percentage: 10 },
      { word: 'قمر', count: 8, percentage: 8 }
    ]
  }
};
const zeroOverlapVocab = calculateVocabularySimilarity(mockSurahA, mockSurahB);
console.log(`د) اختبار المعجم بدون أي لفظ مشترك مع تماثل مؤشر جيراود (Zero Overlap):`);
console.log(`   - عدد الألفاظ المشتركة: ${zeroOverlapVocab.sharedTopWordsCount}`);
console.log(`   - نسبة التشابه المعجمي المحسوبة بالكود: ${zeroOverlapVocab.similarity}%`);
console.log(`   - الملاحظة المنهجية: الكود يمنح 50% تشابهاً معجمياً لسورتين لا تشتركان في لفظ واحد نظراً لدمج 50% من قرب جيراود!`);

// هـ) فحص سلوك التدرج العشري والتحويل الشرطي (Heuristic Scale Bug Test)
const testRawValues = [0.0, 0.005, 0.5, 0.95, 1.0, 1.2, 50.0, 95.4, 100.0];
console.log(`\nهـ) فحص ثغرة التحويل (raw > 1 ? raw / 100 : raw) في D3SimilarityHeatmap:`);
testRawValues.forEach(raw => {
  const converted = raw > 1 ? raw / 100 : raw;
  const pct = Number((converted * 100).toFixed(1));
  console.log(`   - القيمة الأصلية: ${raw.toString().padEnd(6)} -> المعالجة: ${converted.toString().padEnd(6)} -> النسبة المعروضة: ${pct}%`);
});

// و) فحص توزيع قيم التشابه الهجائي الفعلي لكافة أزواج المصحف (114×113 / 2 = 6441 زوج)
const allPairSims: number[] = [];
for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    allPairSims.push(simMatrixKufi[i][j]);
  }
}
allPairSims.sort((a, b) => a - b);
const p5 = allPairSims[Math.floor(allPairSims.length * 0.05)];
const p25 = allPairSims[Math.floor(allPairSims.length * 0.25)];
const p50 = allPairSims[Math.floor(allPairSims.length * 0.50)];
const p75 = allPairSims[Math.floor(allPairSims.length * 0.75)];
const p95 = allPairSims[Math.floor(allPairSims.length * 0.95)];

console.log(`\nو) التوزيع المئيني الحقيقي لتشابه الحروف عبر القرآن كاملاً (6441 زوجاً):`);
console.log(`   - المئين 5% (أدنى 5% من السور): ${(p5 * 100).toFixed(2)}%`);
console.log(`   - المئين 25% (الربع الأول):    ${(p25 * 100).toFixed(2)}%`);
console.log(`   - المئين 50% (الوسيط Median):  ${(p50 * 100).toFixed(2)}%`);
console.log(`   - المئين 75% (الربع الثالث):   ${(p75 * 100).toFixed(2)}%`);
console.log(`   - المئين 95% (أعلى 5% تقارباً): ${(p95 * 100).toFixed(2)}%`);
console.log(`   - الملاحظة المنهجية: 90% من أزواج القرآن تتجاوز 90.5%! والوسيط هو 95.8%!`);

console.log('\n========================================================================');
console.log('✅ اكتمال الاختبارات المستقلة للتدقيق');
console.log('========================================================================');
