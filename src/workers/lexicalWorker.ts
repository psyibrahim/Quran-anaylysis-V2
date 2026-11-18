/**
 * Web Worker for Quranic Lexical Analysis & Zipf Power-Law Processing
 * Offloads heavy tokenization, stopword filtering, lemma unification,
 * Shannon Entropy calculation, and Zipf curve regression off the main thread.
 */

import { 
  analyzeSurahLexiconAdvanced, 
  computeGlobalQuranLexicon, 
  clearLexicalMetricsCache,
  SurahLexicalAnalysis, 
  QuranGlobalLexicalStats 
} from '../utils/lexicalMetrics';
import { QuranSurahCorpus } from '../types';
import type { WordStatisticalRules } from '../types/statisticalStandards';

export type LexicalWorkerRequest = 
  | {
      type: 'ANALYZE_SURAH';
      id: string;
      surah: QuranSurahCorpus;
      excludeStopwords: boolean;
      unifyLemmas: boolean;
      corpusId?: string;
      tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
    }
  | {
      type: 'COMPUTE_GLOBAL';
      id: string;
      corpus: QuranSurahCorpus[];
      excludeStopwords: boolean;
      unifyLemmas: boolean;
      corpusId?: string;
      tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
    }
  | {
      type: 'PREWARM';
      id: string;
      corpus: QuranSurahCorpus[];
      corpusId?: string;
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

// Dedicated in-worker memory caches
const workerSurahCache = new Map<string, SurahLexicalAnalysis>();
const workerGlobalCache = new Map<string, QuranGlobalLexicalStats>();

self.onmessage = (event: MessageEvent<LexicalWorkerRequest>) => {
  const req = event.data;
  if (!req || !req.type) return;

  try {
    switch (req.type) {
      case 'ANALYZE_SURAH': {
        const { id, surah, excludeStopwords, unifyLemmas, corpusId, tokenizationStrategy = 'whitespace' } = req;
        const cid = corpusId || surah.mushaf || (surah.ayahs?.[0]?.numberInHafs !== undefined ? 'madani' : 'kufi');
        const cacheKey = `${cid}_${surah.number}_${excludeStopwords ? 1 : 0}_${unifyLemmas ? 1 : 0}_${tokenizationStrategy}_${surah.ayahs?.length || 0}`;
        
        let result = workerSurahCache.get(cacheKey);
        if (!result) {
          result = analyzeSurahLexiconAdvanced(surah, excludeStopwords, unifyLemmas, cid, tokenizationStrategy);
          workerSurahCache.set(cacheKey, result);
        }

        self.postMessage({
          type: 'SURAH_ANALYZED',
          id,
          result
        } as LexicalWorkerResponse);
        break;
      }

      case 'COMPUTE_GLOBAL': {
        const { id, corpus, excludeStopwords, unifyLemmas, corpusId, tokenizationStrategy = 'whitespace' } = req;
        const cid = corpusId || corpus[0]?.mushaf || (corpus[0]?.ayahs?.[0]?.numberInHafs !== undefined ? 'madani' : 'kufi');
        const cacheKey = `${cid}_global_${corpus.length}_${excludeStopwords ? 1 : 0}_${unifyLemmas ? 1 : 0}_${tokenizationStrategy}`;

        let result = workerGlobalCache.get(cacheKey);
        if (!result) {
          result = computeGlobalQuranLexicon(corpus, excludeStopwords, unifyLemmas, cid, tokenizationStrategy);
          workerGlobalCache.set(cacheKey, result);
        }

        self.postMessage({
          type: 'GLOBAL_COMPUTED',
          id,
          result
        } as LexicalWorkerResponse);
        break;
      }

      case 'PREWARM': {
        const { id, corpus, corpusId, tokenizationStrategy = 'whitespace' } = req;
        const cid = corpusId || corpus[0]?.mushaf || (corpus[0]?.ayahs?.[0]?.numberInHafs !== undefined ? 'madani' : 'kufi');
        const configs = [
          { excludeStopwords: false, unifyLemmas: true },
          { excludeStopwords: true, unifyLemmas: true },
          { excludeStopwords: false, unifyLemmas: false },
          { excludeStopwords: true, unifyLemmas: false },
        ];

        configs.forEach(cfg => {
          const key = `${cid}_global_${corpus.length}_${cfg.excludeStopwords ? 1 : 0}_${cfg.unifyLemmas ? 1 : 0}_${tokenizationStrategy}`;
          if (!workerGlobalCache.has(key)) {
            const res = computeGlobalQuranLexicon(corpus, cfg.excludeStopwords, cfg.unifyLemmas, cid, tokenizationStrategy);
            workerGlobalCache.set(key, res);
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
