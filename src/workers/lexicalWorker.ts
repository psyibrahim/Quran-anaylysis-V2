/**
 * Web Worker for Quranic Lexical Analysis & Zipf Power-Law Processing
 * Offloads heavy tokenization, stopword filtering, lemma unification,
 * Shannon Entropy calculation, and Zipf curve regression off the main thread.
 */

import { 
  analyzeSurahLexiconAdvanced, 
  computeGlobalQuranLexicon, 
  clearLexicalMetricsCache,
  resolveLexicalProfile,
  buildSurahLexicalCacheKey,
  buildGlobalLexicalCacheKey,
  getCorpusId,
  setBoundedCacheEntry,
  SurahLexicalAnalysis, 
  QuranGlobalLexicalStats 
} from '../utils/lexicalMetrics';
import { QuranSurahCorpus } from '../types';
import type { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';

export type LexicalWorkerRequest = 
  | {
      type: 'ANALYZE_SURAH';
      id: string;
      surah: QuranSurahCorpus;
      excludeStopwords: boolean;
      unifyLemmas: boolean;
      corpusId?: string;
      profile?: StatisticalStandardProfile;
      tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
    }
  | {
      type: 'COMPUTE_GLOBAL';
      id: string;
      corpus: QuranSurahCorpus[];
      excludeStopwords: boolean;
      unifyLemmas: boolean;
      corpusId?: string;
      profile?: StatisticalStandardProfile;
      tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
    }
  | {
      type: 'PREWARM';
      id: string;
      corpus: QuranSurahCorpus[];
      corpusId?: string;
      profile?: StatisticalStandardProfile;
      tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
    }
  | {
      type: 'CLEAR_CACHE';
      id: string;
    };

export type LexicalWorkerResponse = 
  | {
      type: 'SURAH_ANALYZED';
      id: string;
      result: SurahLexicalAnalysis;
    }
  | {
      type: 'GLOBAL_COMPUTED';
      id: string;
      result: QuranGlobalLexicalStats;
    }
  | {
      type: 'PREWARM_DONE';
      id: string;
    }
  | {
      type: 'CLEAR_CACHE_DONE';
      id: string;
    }
  | {
      type: 'ERROR';
      id: string;
      error: string;
    };

const MAX_WORKER_SURAH_CACHE = 456;
const MAX_WORKER_GLOBAL_CACHE = 16;

// Dedicated bounded in-worker memory caches
const workerSurahCache = new Map<string, SurahLexicalAnalysis>();
const workerGlobalCache = new Map<string, QuranGlobalLexicalStats>();

self.onmessage = (event: MessageEvent<LexicalWorkerRequest>) => {
  const req = event.data;
  if (!req || !req.type) return;

  try {
    switch (req.type) {
      case 'ANALYZE_SURAH': {
        const { id, surah, excludeStopwords, unifyLemmas, corpusId, profile, tokenizationStrategy } = req;
        const cid = corpusId || getCorpusId(surah);
        const resolvedProfile = resolveLexicalProfile(profile ?? tokenizationStrategy);
        const cacheKey = buildSurahLexicalCacheKey(surah, excludeStopwords, unifyLemmas, cid, resolvedProfile);
        
        let result = workerSurahCache.get(cacheKey);
        if (!result) {
          result = analyzeSurahLexiconAdvanced(surah, excludeStopwords, unifyLemmas, cid, resolvedProfile);
          setBoundedCacheEntry(workerSurahCache, cacheKey, result, MAX_WORKER_SURAH_CACHE);
        } else {
          // Refresh LRU position
          setBoundedCacheEntry(workerSurahCache, cacheKey, result, MAX_WORKER_SURAH_CACHE);
        }

        self.postMessage({
          type: 'SURAH_ANALYZED',
          id,
          result
        } as LexicalWorkerResponse);
        break;
      }

      case 'COMPUTE_GLOBAL': {
        const { id, corpus, excludeStopwords, unifyLemmas, corpusId, profile, tokenizationStrategy } = req;
        const cid = corpusId || getCorpusId(corpus);
        const resolvedProfile = resolveLexicalProfile(profile ?? tokenizationStrategy);
        const cacheKey = buildGlobalLexicalCacheKey(corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile);

        let result = workerGlobalCache.get(cacheKey);
        if (!result) {
          result = computeGlobalQuranLexicon(corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile);
          setBoundedCacheEntry(workerGlobalCache, cacheKey, result, MAX_WORKER_GLOBAL_CACHE);
        } else {
          setBoundedCacheEntry(workerGlobalCache, cacheKey, result, MAX_WORKER_GLOBAL_CACHE);
        }

        self.postMessage({
          type: 'GLOBAL_COMPUTED',
          id,
          result
        } as LexicalWorkerResponse);
        break;
      }

      case 'PREWARM': {
        const { id, corpus, corpusId, profile, tokenizationStrategy } = req;
        const cid = corpusId || getCorpusId(corpus);
        const resolvedProfile = resolveLexicalProfile(profile ?? tokenizationStrategy);
        const configs = [
          { excludeStopwords: false, unifyLemmas: true },
          { excludeStopwords: true, unifyLemmas: true },
          { excludeStopwords: false, unifyLemmas: false },
          { excludeStopwords: true, unifyLemmas: false },
        ];

        configs.forEach(cfg => {
          const key = buildGlobalLexicalCacheKey(corpus, cfg.excludeStopwords, cfg.unifyLemmas, cid, resolvedProfile);
          if (!workerGlobalCache.has(key)) {
            const res = computeGlobalQuranLexicon(corpus, cfg.excludeStopwords, cfg.unifyLemmas, cid, resolvedProfile);
            setBoundedCacheEntry(workerGlobalCache, key, res, MAX_WORKER_GLOBAL_CACHE);
          }
        });

        self.postMessage({
          type: 'PREWARM_DONE',
          id
        } as LexicalWorkerResponse);
        break;
      }

      case 'CLEAR_CACHE': {
        workerSurahCache.clear();
        workerGlobalCache.clear();
        clearLexicalMetricsCache();
        self.postMessage({
          type: 'CLEAR_CACHE_DONE',
          id: req.id
        } as LexicalWorkerResponse);
        break;
      }

      default:
        break;
    }
  } catch (err: any) {
    self.postMessage({
      type: 'ERROR',
      id: req.id,
      error: err?.message || String(err)
    } as LexicalWorkerResponse);
  }
};
