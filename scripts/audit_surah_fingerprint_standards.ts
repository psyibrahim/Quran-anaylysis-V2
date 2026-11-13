/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Standalone Audit Script for Surah Fingerprint Letter Alif & Hamza across 5 Standards
 */

import { getBuiltInProfiles, analyzeTextWithStandard } from '../src/utils/statisticalStandardsEngine';
import corpus from '../src/data/quranCorpus.json';
import surahsPure from '../src/data/surahs_pure.json';
import letterStatsPure from '../src/data/letterStats_pure.json';
import { getEffectiveSurahsAndStats, computeSurahLetterStatsDynamic } from '../src/utils/statisticalStandardsIntegration';
import { SurahData } from '../src/types';

// Let's test on Surah 2 (البقرة) as our rich test subject
const TARGET_SURAH_NUMBER = 2;
const surahCorpus = (corpus as any[]).find(s => s.number === TARGET_SURAH_NUMBER);

if (!surahCorpus) {
  console.error('Surah corpus not found!');
  process.exit(1);
}

const profiles = getBuiltInProfiles();

console.log('='.repeat(80));
console.log(`AUDIT REPORT: Letter Alif & Hamza in Surah ${TARGET_SURAH_NUMBER} (البقرة) Across 5 Profiles`);
console.log('='.repeat(80));

interface AuditRow {
  presetId: string;
  presetName: string;
  engineAlif: number;
  engineHamza: number | undefined;
  engineTotalUnits: number;
  surahDataAlif: number;
  surahDataHamza: number | undefined;
  surahDataTotalChars: number;
  uiLettersDataAlif: number;
  uiLettersDataHamza: number | undefined;
}

const auditRows: AuditRow[] = [];

for (const profile of profiles) {
  // 1. Raw Engine Computation directly on Surah Ayahs
  const engineDynamic = computeSurahLetterStatsDynamic(surahCorpus, profile);
  const engineAlif = engineDynamic.plainCounts['ا'] || 0;
  const engineHamza = profile.categories.some(c => c.symbol === 'ء') 
    ? (engineDynamic.plainCounts['ء'] || 0) 
    : undefined;
  const engineTotalUnits = engineDynamic.totalUnits;

  // 2. Effective Surahs resolution via getEffectiveSurahsAndStats
  const effectiveResult = getEffectiveSurahsAndStats(
    corpus as any[],
    surahsPure as unknown as SurahData[],
    letterStatsPure as any,
    profile
  );
  const targetSurah = effectiveResult.surahs.find(s => s.number === TARGET_SURAH_NUMBER)!;
  const surahDataAlif = targetSurah.letters.plainCounts['ا'] || 0;
  const surahDataHamza = profile.categories.some(c => c.symbol === 'ء')
    ? (targetSurah.letters.plainCounts['ء'] || 0)
    : undefined;
  const surahDataTotalChars = targetSurah.totalChars;

  // 3. UI Component Mapping Simulation (how SurahDetailModal builds lettersData)
  const activeLetters = profile.categories.map(c => c.symbol);
  const uiLettersData = activeLetters.map(letter => ({
    letter,
    plainCount: targetSurah.letters.plainCounts[letter] || 0,
    plainPercent: targetSurah.letters.plainPercentages[letter] || 0
  }));

  const uiAlifItem = uiLettersData.find(item => item.letter === 'ا');
  const uiHamzaItem = uiLettersData.find(item => item.letter === 'ء');

  const uiLettersDataAlif = uiAlifItem ? uiAlifItem.plainCount : 0;
  const uiLettersDataHamza = uiHamzaItem ? uiHamzaItem.plainCount : undefined;

  auditRows.push({
    presetId: profile.id,
    presetName: profile.name,
    engineAlif,
    engineHamza,
    engineTotalUnits,
    surahDataAlif,
    surahDataHamza,
    surahDataTotalChars,
    uiLettersDataAlif,
    uiLettersDataHamza
  });
}

console.table(auditRows.map(r => ({
  'المعيار': r.presetName,
  'معرف المعيار': r.presetId,
  'ألف المحرك': r.engineAlif,
  'همزة المحرك': r.engineHamza ?? '—',
  'وحدات المحرك': r.engineTotalUnits,
  'ألف SurahData': r.surahDataAlif,
  'همزة SurahData': r.surahDataHamza ?? '—',
  'حروف SurahData': r.surahDataTotalChars,
  'ألف الواجهة': r.uiLettersDataAlif,
  'همزة الواجهة': r.uiLettersDataHamza ?? '—'
})));

console.log('\n--- Consistency Verifications ---');
let allConsistent = true;
for (const r of auditRows) {
  const alifConsistent = r.engineAlif === r.surahDataAlif && r.surahDataAlif === r.uiLettersDataAlif;
  const hamzaConsistent = r.engineHamza === r.surahDataHamza && r.surahDataHamza === r.uiLettersDataHamza;
  console.log(`[${r.presetId}]: Alif Pipeline Consistent: ${alifConsistent ? 'PASS' : 'FAIL'} | Hamza Pipeline Consistent: ${hamzaConsistent ? 'PASS' : 'FAIL'}`);
  if (!alifConsistent || !hamzaConsistent) allConsistent = false;
}

if (!allConsistent) {
  console.error('\nPipeline Inconsistency Detected!');
  process.exit(1);
} else {
  console.log('\nALL 5 PROFILES PASS PIPELINE CONSISTENCY CHECK!');
}
