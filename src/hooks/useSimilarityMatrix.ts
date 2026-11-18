/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Custom hook providing asynchronous worker-backed computation and LRU caching
 * for 114x114 Surah similarity matrices.
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { SurahData } from '../types';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { SimilarityCriterionId, resolveSurahMushaf } from '../utils/similarityMetrics';
import { 
  buildMatrixCacheKey, 
  getCachedSimilarityMatrix, 
  setCachedSimilarityMatrix 
} from '../utils/similarityMatrixCache';
import { computeSimilarityMatrix } from '../utils/similarityMatrixEngine';
import { SimilarityWorkerRequest, SimilarityWorkerResponse } from '../workers/similarityWorker';

interface UseSimilarityMatrixProps {
  criterion: SimilarityCriterionId;
  surahs: SurahData[];
  baseLettersMatrix: number[][];
  profileHash?: string;
  profile?: StatisticalStandardProfile;
  mushafType?: string;
  categoryCount?: number;
}

interface UseSimilarityMatrixReturn {
  matrix: number[][] | null;
  isCalculating: boolean;
  error: string | null;
}

export function useSimilarityMatrix({
  criterion,
  surahs,
  baseLettersMatrix,
  profileHash = 'baseline',
  profile,
  mushafType,
  categoryCount = 28
}: UseSimilarityMatrixProps): UseSimilarityMatrixReturn {
  const effectiveMushafType = useMemo(() => {
    if (mushafType && mushafType.trim()) return mushafType.trim();
    if (surahs[0]?.mushaf) return surahs[0].mushaf;
    return resolveSurahMushaf(surahs[0]);
  }, [mushafType, surahs]);

  const cacheKey = useMemo(() => {
    return buildMatrixCacheKey(criterion, surahs.length, profileHash, effectiveMushafType, categoryCount);
  }, [criterion, surahs.length, profileHash, effectiveMushafType, categoryCount]);

  // Initial matrix: letters uses baseLettersMatrix directly; otherwise check cache or initialize to null while calculating
  const [matrix, setMatrix] = useState<number[][] | null>(() => {
    if (criterion === 'letters') {
      return baseLettersMatrix;
    }
    const cached = getCachedSimilarityMatrix(cacheKey);
    if (cached) {
      return cached;
    }
    return null;
  });

  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const currentRequestIdRef = useRef<string>('');

  // Setup Web Worker instance
  useEffect(() => {
    if (typeof Worker === 'undefined') return;

    try {
      const worker = new Worker(
        new URL('../workers/similarityWorker.ts', import.meta.url),
        { type: 'module' }
      );

      worker.onmessage = (event: MessageEvent<SimilarityWorkerResponse>) => {
        const msg = event.data;
        if (!msg) return;

        // Discard stale responses from previous requests
        if (msg.requestId !== currentRequestIdRef.current) {
          return;
        }

        if (msg.type === 'MATRIX_COMPUTED' && msg.matrix) {
          setCachedSimilarityMatrix(cacheKey, msg.matrix);
          setMatrix(msg.matrix);
          setIsCalculating(false);
          setError(null);
        } else if (msg.type === 'ERROR') {
          console.warn('Worker similarity error, falling back to sync:', msg.error);
          // Fallback to sync computation
          try {
            const fallbackMatrix = computeSimilarityMatrix(
              criterion,
              surahs,
              baseLettersMatrix,
              undefined,
              profile,
              effectiveMushafType
            );
            setCachedSimilarityMatrix(cacheKey, fallbackMatrix);
            setMatrix(fallbackMatrix);
          } catch (syncErr: any) {
            setError(syncErr?.message || 'Error computing matrix');
          }
          setIsCalculating(false);
        }
      };

      worker.onerror = (err) => {
        console.warn('Worker error event:', err);
        setIsCalculating(false);
      };

      workerRef.current = worker;

      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch (e) {
      console.warn('Web Worker initialization unavailable, falling back to sync:', e);
    }
  }, [cacheKey, criterion, surahs, baseLettersMatrix, profile, effectiveMushafType]);

  // Trigger matrix calculation or instant cache retrieval
  useEffect(() => {
    // 1. Letters criterion: fast path
    if (criterion === 'letters') {
      setMatrix(baseLettersMatrix);
      setIsCalculating(false);
      setError(null);
      return;
    }

    // 2. Cache hit: instant 0ms retrieval!
    const cached = getCachedSimilarityMatrix(cacheKey);
    if (cached) {
      setMatrix(cached);
      setIsCalculating(false);
      setError(null);
      return;
    }

    // 3. Cache miss: dispatch computation (reset matrix to null so stale/mismatched letters matrix is not displayed under another criterion)
    setIsCalculating(true);
    setMatrix(null);
    setError(null);
    const requestId = `req_${criterion}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    currentRequestIdRef.current = requestId;

    if (workerRef.current) {
      const req: SimilarityWorkerRequest = {
        type: 'COMPUTE_MATRIX',
        requestId,
        criterion,
        surahs,
        baseLettersMatrix,
        corpusId: effectiveMushafType,
        profile
      };
      workerRef.current.postMessage(req);
    } else {
      // Synchronous fallback if Web Worker is unsupported in runtime
      try {
        const computed = computeSimilarityMatrix(
          criterion,
          surahs,
          baseLettersMatrix,
          undefined,
          profile,
          effectiveMushafType
        );
        setCachedSimilarityMatrix(cacheKey, computed);
        setMatrix(computed);
      } catch (err: any) {
        setError(err?.message || 'Error computing matrix');
      }
      setIsCalculating(false);
    }
  }, [criterion, cacheKey, surahs, baseLettersMatrix, effectiveMushafType, profile]);

  return {
    matrix,
    isCalculating,
    error
  };
}
