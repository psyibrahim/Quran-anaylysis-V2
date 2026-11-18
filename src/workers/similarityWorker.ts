/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Web Worker for asynchronous off-main-thread computation of 114x114 Surah similarity matrices.
 * Prevents UI thread blockage, frame drops, and latency during matrix calculations.
 */

import { SurahData } from '../types';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { SimilarityCriterionId } from '../utils/similarityMetrics';
import { computeSimilarityMatrix } from '../utils/similarityMatrixEngine';

export interface SimilarityWorkerRequest {
  type: 'COMPUTE_MATRIX';
  requestId: string;
  criterion: SimilarityCriterionId;
  surahs: SurahData[];
  baseLettersMatrix?: number[][];
  corpusId?: string;
  profile?: StatisticalStandardProfile;
}

export interface SimilarityWorkerResponse {
  type: 'MATRIX_COMPUTED' | 'ERROR';
  requestId: string;
  criterion: SimilarityCriterionId;
  matrix?: number[][];
  durationMs?: number;
  error?: string;
}

self.onmessage = (event: MessageEvent<SimilarityWorkerRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'COMPUTE_MATRIX') return;

  const { requestId, criterion, surahs, baseLettersMatrix, corpusId, profile } = req;
  const start = performance.now();

  try {
    const matrix = computeSimilarityMatrix(criterion, surahs, baseLettersMatrix, undefined, profile, corpusId);
    const durationMs = performance.now() - start;

    const response: SimilarityWorkerResponse = {
      type: 'MATRIX_COMPUTED',
      requestId,
      criterion,
      matrix,
      durationMs
    };

    self.postMessage(response);
  } catch (err: any) {
    const response: SimilarityWorkerResponse = {
      type: 'ERROR',
      requestId,
      criterion,
      error: err?.message || String(err)
    };
    self.postMessage(response);
  }
};
