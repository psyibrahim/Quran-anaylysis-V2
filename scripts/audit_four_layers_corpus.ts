import fs from 'fs';
import path from 'path';
import { QuranSurahCorpus } from '../src/types';
import { 
  normalizeTokenConservative, 
  normalizeTokenExpanded 
} from '../src/utils/mutashabihatDiff';
import { 
  analyzeQuranWordToken, 
  detectQuranicDual, 
  stemNounToken, 
  stripCoordinationPrefix 
} from '../src/utils/mutashabihatEngine';

interface CorpusAuditReport {
  name: string;
  totalSurahs: number;
  totalVerses: number;
  totalRawWords: number;
  uniqueRawWords: number;
  uniqueConservativeWords: number;
  uniqueExpandedWords: number;
  confirmedMorphologicalTransformations: number;
  unresolvedAnalyses: number;
  protectedDualsCount: number;
  protectedFiveVerbsCount: number;
  protectedNamesAndBrokenPluralsAndRadicalNun: number;
  conservativeCollisions: number;
  expandedCollisions: number;
  coordinationStrippedCount: number;
  soundPluralUnifiedCount: number;
}

function auditCorpus(name: string, corpusPath: string): CorpusAuditReport {
  const rawData = fs.readFileSync(corpusPath, 'utf8');
  const corpus: QuranSurahCorpus[] = JSON.parse(rawData);

  let totalVerses = 0;
  let totalRawWords = 0;
  const rawWordsSet = new Set<string>();
  const conservativeWordsSet = new Set<string>();
  const expandedWordsSet = new Set<string>();

  const conservativeCollisionsMap = new Map<string, Set<string>>();
  const expandedCollisionsMap = new Map<string, Set<string>>();

  let confirmedTransformations = 0;
  let unresolvedAnalyses = 0;
  let protectedDuals = 0;
  let protectedFiveVerbs = 0;
  let protectedNamesBrokenRadicalNun = 0;
  let coordinationStrippedCount = 0;
  let soundPluralUnifiedCount = 0;

  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      totalVerses++;
      const words = (ayah.textUthmani || '').trim().split(/\s+/).filter(Boolean);
      totalRawWords += words.length;

      for (const w of words) {
        rawWordsSet.add(w);
        const analysis = analyzeQuranWordToken(w);

        conservativeWordsSet.add(analysis.conservative);
        expandedWordsSet.add(analysis.expanded);

        // Collisions map
        if (!conservativeCollisionsMap.has(analysis.conservative)) {
          conservativeCollisionsMap.set(analysis.conservative, new Set());
        }
        conservativeCollisionsMap.get(analysis.conservative)!.add(w);

        if (!expandedCollisionsMap.has(analysis.expanded)) {
          expandedCollisionsMap.set(analysis.expanded, new Set());
        }
        expandedCollisionsMap.get(analysis.expanded)!.add(w);

        // Morphological stats
        if (analysis.morphology.transformationsApplied.length > 0) {
          confirmedTransformations++;
        }
        if (analysis.morphology.coordinationConfidence === 'ambiguous' || analysis.morphology.partOfSpeech === 'unresolved') {
          unresolvedAnalyses++;
        }
        if (analysis.morphology.grammaticalNumber === 'dual') {
          protectedDuals++;
        }
        if (analysis.morphology.partOfSpeech === 'verb' && (analysis.conservative.endsWith('ون') || analysis.conservative.endsWith('ين'))) {
          protectedFiveVerbs++;
        }
        if (analysis.morphology.evidence.includes('اسم علم') || analysis.morphology.evidence.includes('جمع تكسير') || analysis.morphology.evidence.includes('نون أصلية')) {
          protectedNamesBrokenRadicalNun++;
        }
        if (analysis.morphology.coordinationPrefix !== null) {
          coordinationStrippedCount++;
        }
        if (analysis.morphology.pluralInflection !== null) {
          soundPluralUnifiedCount++;
        }
      }
    }
  }

  // Count collisions where distinct underlying words share a single key
  let conservativeCollisions = 0;
  for (const set of conservativeCollisionsMap.values()) {
    if (set.size > 1) conservativeCollisions++;
  }

  let expandedCollisions = 0;
  for (const set of expandedCollisionsMap.values()) {
    if (set.size > 1) expandedCollisions++;
  }

  return {
    name,
    totalSurahs: corpus.length,
    totalVerses,
    totalRawWords,
    uniqueRawWords: rawWordsSet.size,
    uniqueConservativeWords: conservativeWordsSet.size,
    uniqueExpandedWords: expandedWordsSet.size,
    confirmedMorphologicalTransformations: confirmedTransformations,
    unresolvedAnalyses,
    protectedDualsCount: protectedDuals,
    protectedFiveVerbsCount: protectedFiveVerbs,
    protectedNamesAndBrokenPluralsAndRadicalNun: protectedNamesBrokenRadicalNun,
    conservativeCollisions,
    expandedCollisions,
    coordinationStrippedCount,
    soundPluralUnifiedCount
  };
}

async function runFullAudit() {
  console.log('====================================================');
  console.log('   4-LAYER FULL CORPUS AUDIT RUNNER (HAFS & WARSH)   ');
  console.log('====================================================\n');

  const kufiPath = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
  const madaniPath = path.resolve(process.cwd(), 'src/data/madani/quranCorpus_madani.json');

  const kufiReport = auditCorpus('المصحف الكوفي (رواية حفص عن عاصم)', kufiPath);
  const madaniReport = auditCorpus('المصحف المدني (رواية ورش عن نافع)', madaniPath);

  console.log('--- 1. المصحف الكوفي (حفص) ---');
  console.log(JSON.stringify(kufiReport, null, 2));

  console.log('\n--- 2. المصحف المدني (ورش) ---');
  console.log(JSON.stringify(madaniReport, null, 2));

  const fullReport = {
    generatedAt: new Date().toISOString(),
    kufi: kufiReport,
    madani: madaniReport
  };

  const outputPath = path.resolve(process.cwd(), 'scripts/four_layers_audit_report.json');
  fs.writeFileSync(outputPath, JSON.stringify(fullReport, null, 2), 'utf8');
  console.log(`\nAudit saved cleanly to: ${outputPath}`);
}

runFullAudit().catch(err => {
  console.error('Audit run failed:', err);
  process.exit(1);
});
