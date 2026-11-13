/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Verification Test Suite for Global Statistical Standards Switcher
 */

import {
  getBuiltInProfiles,
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  loadStoredStandards,
  saveStoredStandards,
  STORAGE_KEY_STANDARDS
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats
} from '../src/utils/statisticalStandardsIntegration';
import corpus from '../src/data/quranCorpus.json';
import surahsPure from '../src/data/surahs_pure.json';
import letterStatsPure from '../src/data/letterStats_pure.json';
import { SurahData } from '../src/types';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, testName: string, details?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${testName}`);
  } else {
    console.error(`  ✗ ${testName} FAILED`);
    if (details) console.error(`    Details: ${details}`);
    process.exitCode = 1;
  }
}

console.log('===============================================================');
console.log('Test Suite: Global Statistical Standards Switcher & Lifecycle');
console.log('===============================================================\n');

// ----------------------------------------------------------------------------
// 1. Five Presets Availability and Specification
// ----------------------------------------------------------------------------
console.log('--- 1. Verification of the 5 Exact Built-in Standard Profiles ---');

const builtIns = getBuiltInProfiles();
assert(builtIns.length === 5, 'Exactly 5 built-in standards exist in the system');

const expectedIds = [
  'preset_baseline_28',
  'preset_independent_hamza_29',
  'preset_hamza_by_seat',
  'preset_unified_alif_family',
  'preset_advanced_phonetic'
];

for (const id of expectedIds) {
  const found = builtIns.find(p => p.id === id);
  assert(found !== undefined, `Profile with ID "${id}" is present and valid`);
}

// ----------------------------------------------------------------------------
// 2. Active Profile State Switching & Dynamic Pipeline
// ----------------------------------------------------------------------------
console.log('\n--- 2. Single-Click Switching Across All 5 Standards ---');

interface ExpectedValues {
  alif: number;
  hamza: number | undefined;
  totalChars: number;
  categoriesCount: number;
}

const EXPECTATIONS: Record<string, ExpectedValues> = {
  'preset_baseline_28': { alif: 4586, hamza: undefined, totalChars: 25887, categoriesCount: 28 },
  'preset_independent_hamza_29': { alif: 4335, hamza: 251, totalChars: 25887, categoriesCount: 29 },
  'preset_hamza_by_seat': { alif: 4214, hamza: 251, totalChars: 25887, categoriesCount: 29 },
  'preset_unified_alif_family': { alif: 4586, hamza: undefined, totalChars: 25887, categoriesCount: 28 },
  'preset_advanced_phonetic': { alif: 5062, hamza: 251, totalChars: 26614, categoriesCount: 29 }
};

for (const profile of builtIns) {
  const exp = EXPECTATIONS[profile.id];
  assert(exp !== undefined, `Expectation configured for ${profile.id}`);

  // Simulate pipeline execution upon switcher selection
  const result = getEffectiveSurahsAndStats(
    corpus as any[],
    surahsPure as unknown as SurahData[],
    letterStatsPure as any,
    profile
  );

  const s2 = result.surahs.find(s => s.number === 2)!;
  const actualAlif = s2.letters.plainCounts['ا'];
  const actualHamza = s2.letters.plainCounts['ء'];
  const actualTotal = s2.totalChars;

  assert(
    actualAlif === exp.alif,
    `[${profile.name}] Surah 2 Alif count is ${exp.alif} (got ${actualAlif})`
  );
  assert(
    actualHamza === exp.hamza,
    `[${profile.name}] Surah 2 Hamza count is ${exp.hamza ?? 'undefined'} (got ${actualHamza ?? 'undefined'})`
  );
  assert(
    actualTotal === exp.totalChars,
    `[${profile.name}] Surah 2 total characters is ${exp.totalChars} (got ${actualTotal})`
  );
  assert(
    profile.categories.length === exp.categoriesCount,
    `[${profile.name}] Category count is ${exp.categoriesCount}`
  );
}

// ----------------------------------------------------------------------------
// 3. Cross-Tool Global State Continuity
// ----------------------------------------------------------------------------
console.log('\n--- 3. Cross-Tool Continuity: Switcher Stays Identical Across Tools ---');

// Simulate state held in context
let currentActiveProfileId = 'preset_independent_hamza_29';
let currentActiveProfile = builtIns.find(p => p.id === currentActiveProfileId)!;

// Tool A: Quran Reader accesses active standard
const toolA_Surahs = getEffectiveSurahsAndStats(corpus as any[], surahsPure as any, letterStatsPure as any, currentActiveProfile).surahs;
const toolA_S2 = toolA_Surahs.find(s => s.number === 2)!;
assert(toolA_S2.letters.plainCounts['ا'] === 4335, 'Tool A (Quran Reader) sees 4,335 Alifs under Independent Hamza');

// User switches standard to Hamza by Seat while in Tool A
currentActiveProfileId = 'preset_hamza_by_seat';
currentActiveProfile = builtIns.find(p => p.id === currentActiveProfileId)!;

// User navigates to Tool B (Surah Detail Modal / Fingerprint Analysis)
const toolB_Surahs = getEffectiveSurahsAndStats(corpus as any[], surahsPure as any, letterStatsPure as any, currentActiveProfile).surahs;
const toolB_S2 = toolB_Surahs.find(s => s.number === 2)!;
assert(toolB_S2.letters.plainCounts['ا'] === 4214, 'Tool B (Surah Detail Modal) immediately reflects 4,214 Alifs under Hamza by Seat without reload');

// User navigates to Tool C (Letters Heatmap / LettersLab)
const toolC_Result = getEffectiveSurahsAndStats(corpus as any[], surahsPure as any, letterStatsPure as any, currentActiveProfile);
assert(toolC_Result.letterStats.letters.includes('ء'), 'Tool C (LettersLab) includes Hamza category symbol in active letters');

// User navigates to Tool D (Dashboard)
const toolD_TotalLetters = toolC_Result.surahs.reduce((sum, s) => sum + s.totalChars, 0);
assert(toolD_TotalLetters === 325754, 'Tool D (Dashboard) total chars under seat standard preserves letter count 325,754 (full text with Fatiha ayah 1)');

// ----------------------------------------------------------------------------
// 4. Persistence Round-Trip
// ----------------------------------------------------------------------------
console.log('\n--- 4. Persistence Mechanism Round-Trip ---');

// Test storage object structure
const mockStorage = {
  version: 1,
  activeProfileId: 'preset_advanced_phonetic',
  customProfiles: []
};

// Mock localStorage in node environment if needed
let storedValue: string | null = null;
const origLocalStorage = (global as any).localStorage;
(global as any).localStorage = {
  getItem: (key: string) => (key === STORAGE_KEY_STANDARDS ? storedValue : null),
  setItem: (key: string, val: string) => { if (key === STORAGE_KEY_STANDARDS) storedValue = val; },
  removeItem: (key: string) => { if (key === STORAGE_KEY_STANDARDS) storedValue = null; }
};

saveStoredStandards(mockStorage);
const loaded = loadStoredStandards();
assert(
  loaded.activeProfileId === 'preset_advanced_phonetic',
  'Persisted active profile ID is preserved across sessions via localStorage'
);

// Restore original
if (origLocalStorage) (global as any).localStorage = origLocalStorage;

console.log('\n===============================================================');
console.log(`Global Standards Switcher Verification Complete: ${passedTests}/${totalTests} Passed.`);
console.log('===============================================================');
