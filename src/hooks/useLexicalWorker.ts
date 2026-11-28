import { useState, useEffect, useRef, useMemo } from 'react';
import { QuranSurahCorpus } from '../types';
import { 
  SurahLexicalAnalysis, 
  QuranGlobalLexicalStats,
  analyzeSurahLexiconAdvanced,
  computeGlobalQuranLexicon,
  clearLexicalMetricsCache,
  resolveLexicalProfile,
  buildSurahLexicalCacheKey,
  buildGlobalLexicalCacheKey,
  getCorpusId,
  setBoundedCacheEntry
} from '../utils/lexicalMetrics';
import { LexicalWorkerRequest, LexicalWorkerResponse } from '../workers/lexicalWorker';
import type { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';

const MAX_CLIENT_SURAH_CACHE = 456;
const MAX_CLIENT_GLOBAL_CACHE = 16;

// Bounded multi-tier client-side memoization caches
const globalClientSurahCache = new Map<string, SurahLexicalAnalysis>();
const globalClientGlobalCache = new Map<string, QuranGlobalLexicalStats>();
const activeLexicalWorkers = new Set<Worker>();
let clientCacheEpoch = 0;

export function getClientLexicalCacheStats(): {
  surahCacheSize: number;
  globalCacheSize: number;
  maxSurahCacheSize: number;
  maxGlobalCacheSize: number;
  epoch: number;
} {
  return {
    surahCacheSize: globalClientSurahCache.size,
    globalCacheSize: globalClientGlobalCache.size,
    maxSurahCacheSize: MAX_CLIENT_SURAH_CACHE,
    maxGlobalCacheSize: MAX_CLIENT_GLOBAL_CACHE,
    epoch: clientCacheEpoch
  };
}

export function clearClientLexicalCaches(): void {
  clientCacheEpoch++;
  globalClientSurahCache.clear();
  globalClientGlobalCache.clear();
  clearLexicalMetricsCache();
  const clearId = `clear_${Date.now()}_${clientCacheEpoch}`;
  activeLexicalWorkers.forEach(worker => {
    try {
      worker.postMessage({
        type: 'CLEAR_CACHE',
        id: clearId
      } as LexicalWorkerRequest);
    } catch {
      // ignore already-terminated workers
    }
  });
}

interface PendingWorkerRequest {
  kind: 'surah' | 'global' | 'prewarm';
  cacheKey: string;
  seq: number;
  epoch: number;
  isPrimary: boolean;
  onResult?: (data: any) => void;
  onErrorFallback?: () => void;
}

export interface LexicalWorkerSessionCallbacks {
  onSurahResult: (result: SurahLexicalAnalysis) => void;
  onGlobalResult: (result: QuranGlobalLexicalStats) => void;
  onCalculatingChange: (isCalculating: boolean) => void;
}

/**
 * Sequence-guarded Worker request & response coordinator.
 * Prevents stale/out-of-order Worker responses from overwriting newer selections or rule changes,
 * tracks concurrent primary requests accurately, and handles Worker ERROR fallbacks cleanly.
 */
export class LexicalWorkerSession {
  private seqCounter = 0;
  private latestSurahSeq = 0;
  private latestGlobalSeq = 0;
  private activeSurahKey = '';
  private activeGlobalKey = '';
  private pendingRequests = new Map<string, PendingWorkerRequest>();
  private callbacks: LexicalWorkerSessionCallbacks;

  constructor(callbacks: LexicalWorkerSessionCallbacks) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: LexicalWorkerSessionCallbacks): void {
    this.callbacks = callbacks;
  }

  public setActiveKeys(surahKey: string, globalKey: string): void {
    this.activeSurahKey = surahKey;
    this.activeGlobalKey = globalKey;
  }

  public hasPendingPrimary(): boolean {
    for (const meta of this.pendingRequests.values()) {
      if (meta.isPrimary) return true;
    }
    return false;
  }

  public registerSurahRequest(
    cacheKey: string,
    isPrimary: boolean,
    onErrorFallback?: () => void
  ): string {
    const seq = ++this.seqCounter;
    const reqId = `surah_${seq}`;
    if (isPrimary) {
      this.latestSurahSeq = seq;
      this.activeSurahKey = cacheKey;
    }
    this.pendingRequests.set(reqId, {
      kind: 'surah',
      cacheKey,
      seq,
      epoch: clientCacheEpoch,
      isPrimary,
      onResult: isPrimary ? (res: SurahLexicalAnalysis) => this.callbacks.onSurahResult(res) : undefined,
      onErrorFallback
    });
    if (isPrimary) {
      this.callbacks.onCalculatingChange(true);
    }
    return reqId;
  }

  public registerGlobalRequest(
    cacheKey: string,
    isPrimary: boolean,
    onErrorFallback?: () => void
  ): string {
    const seq = ++this.seqCounter;
    const reqId = `global_${seq}`;
    if (isPrimary) {
      this.latestGlobalSeq = seq;
      this.activeGlobalKey = cacheKey;
    }
    this.pendingRequests.set(reqId, {
      kind: 'global',
      cacheKey,
      seq,
      epoch: clientCacheEpoch,
      isPrimary,
      onResult: isPrimary ? (res: QuranGlobalLexicalStats) => this.callbacks.onGlobalResult(res) : undefined,
      onErrorFallback
    });
    if (isPrimary) {
      this.callbacks.onCalculatingChange(true);
    }
    return reqId;
  }

  public markSurahResolvedSync(cacheKey: string): void {
    this.latestSurahSeq = ++this.seqCounter;
    this.activeSurahKey = cacheKey;
    this.callbacks.onCalculatingChange(this.hasPendingPrimary());
  }

  public markGlobalResolvedSync(cacheKey: string): void {
    this.latestGlobalSeq = ++this.seqCounter;
    this.activeGlobalKey = cacheKey;
    this.callbacks.onCalculatingChange(this.hasPendingPrimary());
  }

  public handleWorkerMessage(msg: LexicalWorkerResponse): void {
    if (!msg) return;
    const meta = this.pendingRequests.get(msg.id);
    if (!meta) return;
    this.pendingRequests.delete(msg.id);

    const sameEpoch = meta.epoch === clientCacheEpoch;

    if (msg.type === 'SURAH_ANALYZED') {
      if (sameEpoch) {
        setBoundedCacheEntry(globalClientSurahCache, meta.cacheKey, msg.result, MAX_CLIENT_SURAH_CACHE);
      }
      if (
        meta.isPrimary &&
        sameEpoch &&
        meta.seq === this.latestSurahSeq &&
        meta.cacheKey === this.activeSurahKey
      ) {
        meta.onResult?.(msg.result);
      }
      this.callbacks.onCalculatingChange(this.hasPendingPrimary());
    } else if (msg.type === 'GLOBAL_COMPUTED') {
      if (sameEpoch) {
        setBoundedCacheEntry(globalClientGlobalCache, meta.cacheKey, msg.result, MAX_CLIENT_GLOBAL_CACHE);
      }
      if (
        meta.isPrimary &&
        sameEpoch &&
        meta.seq === this.latestGlobalSeq &&
        meta.cacheKey === this.activeGlobalKey
      ) {
        meta.onResult?.(msg.result);
      }
      this.callbacks.onCalculatingChange(this.hasPendingPrimary());
    } else if (msg.type === 'ERROR') {
      const isCurrentPrimary =
        meta.isPrimary &&
        sameEpoch &&
        ((meta.kind === 'surah' && meta.seq === this.latestSurahSeq && meta.cacheKey === this.activeSurahKey) ||
         (meta.kind === 'global' && meta.seq === this.latestGlobalSeq && meta.cacheKey === this.activeGlobalKey));
      if (isCurrentPrimary) {
        meta.onErrorFallback?.();
      }
      this.callbacks.onCalculatingChange(this.hasPendingPrimary());
    }
  }

  public reset(): void {
    this.pendingRequests.clear();
    this.callbacks.onCalculatingChange(false);
  }
}

interface UseLexicalWorkerProps {
  currentSurah?: QuranSurahCorpus;
  corpus: QuranSurahCorpus[];
  excludeStopwords: boolean;
  unifyLemmas: boolean;
  enableGlobalAtlas: boolean;
  corpusId?: string;
  profile?: StatisticalStandardProfile;
  tokenizationStrategy?: WordStatisticalRules['tokenizationStrategy'];
}

const EMPTY_FALLBACK_ANALYSIS: SurahLexicalAnalysis = {
  surahNumber: 1,
  surahName: 'الفاتحة',
  totalTokens: 29,
  uniqueTypes: 21,
  ttr: 72.4,
  guiraudIndex: 3.9,
  shannonEntropy: 4.1,
  normalizedEntropy: 0.93,
  hapaxCount: 16,
  hapaxPercentage: 76.2,
  topWords: [],
  zipfCurve: [],
  zipfTiers: [],
  zipfSlope: null,
  zipfIntercept: null,
  powerLawExponent: null,
  zipfR2: null,
  regressionPointsCount: 0,
  zipfTiersCount: 0,
  zipfFitQuality: 'inestimable',
  zipfStatusMessage: 'جاري تهيئة البيانات...'
};

export function useLexicalWorker({
  currentSurah,
  corpus,
  excludeStopwords,
  unifyLemmas,
  enableGlobalAtlas,
  corpusId,
  profile,
  tokenizationStrategy = 'whitespace'
}: UseLexicalWorkerProps) {
  const resolvedProfile = useMemo(
    () => resolveLexicalProfile(profile ?? tokenizationStrategy),
    [profile, tokenizationStrategy]
  );

  // Deterministic corpus identity
  const cid = corpusId || getCorpusId(currentSurah || corpus);

  // Canonical profile- & content-aware cache keys
  const surahKey = useMemo(
    () => (currentSurah
      ? buildSurahLexicalCacheKey(currentSurah, excludeStopwords, unifyLemmas, cid, resolvedProfile)
      : ''),
    [currentSurah, excludeStopwords, unifyLemmas, cid, resolvedProfile]
  );

  const globalKey = useMemo(
    () => buildGlobalLexicalCacheKey(corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile),
    [corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile]
  );

  // Initial values from cache if already present (0ms latency!)
  const [surahAnalysis, setSurahAnalysis] = useState<SurahLexicalAnalysis>(() => {
    if (surahKey && globalClientSurahCache.has(surahKey)) {
      return globalClientSurahCache.get(surahKey)!;
    }
    if (currentSurah) {
      const res = analyzeSurahLexiconAdvanced(currentSurah, excludeStopwords, unifyLemmas, cid, resolvedProfile);
      setBoundedCacheEntry(globalClientSurahCache, surahKey, res, MAX_CLIENT_SURAH_CACHE);
      return res;
    }
    return EMPTY_FALLBACK_ANALYSIS;
  });

  const [globalLexicon, setGlobalLexicon] = useState<QuranGlobalLexicalStats | null>(() => {
    if (!enableGlobalAtlas) return null;
    if (globalClientGlobalCache.has(globalKey)) {
      return globalClientGlobalCache.get(globalKey)!;
    }
    return null;
  });

  const [isWorkerCalculating, setIsWorkerCalculating] = useState<boolean>(false);
  const workerRef = useRef<Worker | null>(null);
  const sessionRef = useRef<LexicalWorkerSession | null>(null);

  if (!sessionRef.current) {
    sessionRef.current = new LexicalWorkerSession({
      onSurahResult: setSurahAnalysis,
      onGlobalResult: setGlobalLexicon,
      onCalculatingChange: setIsWorkerCalculating
    });
  }
  sessionRef.current.setCallbacks({
    onSurahResult: setSurahAnalysis,
    onGlobalResult: setGlobalLexicon,
    onCalculatingChange: setIsWorkerCalculating
  });
  sessionRef.current.setActiveKeys(surahKey, globalKey);

  // Initialize Worker once per corpus/cid
  useEffect(() => {
    if (typeof Worker === 'undefined') return;

    try {
      const worker = new Worker(
        new URL('../workers/lexicalWorker.ts', import.meta.url),
        { type: 'module' }
      );
      activeLexicalWorkers.add(worker);

      worker.onmessage = (event: MessageEvent<LexicalWorkerResponse>) => {
        sessionRef.current?.handleWorkerMessage(event.data);
      };

      workerRef.current = worker;

      return () => {
        sessionRef.current?.reset();
        activeLexicalWorkers.delete(worker);
        worker.terminate();
        workerRef.current = null;
      };
    } catch (e) {
      console.warn('Web Worker initialization fallback to sync execution:', e);
    }
  }, [corpus, cid]);

  // Speculative prewarm when corpus or active profile changes
  useEffect(() => {
    if (!workerRef.current || !corpus || corpus.length === 0) return;
    const prewarmId = `prewarm_${Date.now()}`;
    workerRef.current.postMessage({
      type: 'PREWARM',
      id: prewarmId,
      corpus,
      corpusId: cid,
      profile: resolvedProfile
    } as LexicalWorkerRequest);
  }, [corpus, cid, resolvedProfile]);

  // Synchronous or asynchronous Surah Analysis execution
  useEffect(() => {
    if (!currentSurah || !sessionRef.current) return;
    const session = sessionRef.current;

    // 1. Instant Cache Hit: Return immediately with 0 delay!
    if (globalClientSurahCache.has(surahKey)) {
      const cached = globalClientSurahCache.get(surahKey)!;
      setBoundedCacheEntry(globalClientSurahCache, surahKey, cached, MAX_CLIENT_SURAH_CACHE);
      session.markSurahResolvedSync(surahKey);
      setSurahAnalysis(cached);
      return;
    }

    const computeSyncFallback = () => {
      const res = analyzeSurahLexiconAdvanced(currentSurah, excludeStopwords, unifyLemmas, cid, resolvedProfile);
      setBoundedCacheEntry(globalClientSurahCache, surahKey, res, MAX_CLIENT_SURAH_CACHE);
      setSurahAnalysis(res);
    };

    // 2. Offload to Web Worker if available
    if (workerRef.current) {
      const reqId = session.registerSurahRequest(surahKey, true, computeSyncFallback);

      workerRef.current.postMessage({
        type: 'ANALYZE_SURAH',
        id: reqId,
        surah: currentSurah,
        excludeStopwords,
        unifyLemmas,
        corpusId: cid,
        profile: resolvedProfile
      } as LexicalWorkerRequest);

      // Speculatively precompute remaining 3 toggle states for this surah in background
      const perms = [
        { sw: !excludeStopwords, lem: unifyLemmas },
        { sw: excludeStopwords, lem: !unifyLemmas },
        { sw: !excludeStopwords, lem: !unifyLemmas },
      ];
      perms.forEach(p => {
        const permKey = buildSurahLexicalCacheKey(currentSurah, p.sw, p.lem, cid, resolvedProfile);
        if (!globalClientSurahCache.has(permKey)) {
          const permReqId = session.registerSurahRequest(permKey, false);
          workerRef.current?.postMessage({
            type: 'ANALYZE_SURAH',
            id: permReqId,
            surah: currentSurah,
            excludeStopwords: p.sw,
            unifyLemmas: p.lem,
            corpusId: cid,
            profile: resolvedProfile
          } as LexicalWorkerRequest);
        }
      });
    } else {
      // 3. Fallback to synchronous calculation
      session.markSurahResolvedSync(surahKey);
      computeSyncFallback();
    }
  }, [surahKey, currentSurah, excludeStopwords, unifyLemmas, cid, resolvedProfile]);

  // Global Quran Atlas Lexicon calculation
  useEffect(() => {
    if (!enableGlobalAtlas || !sessionRef.current) {
      return;
    }
    const session = sessionRef.current;

    // 1. Instant Cache Hit
    if (globalClientGlobalCache.has(globalKey)) {
      const cached = globalClientGlobalCache.get(globalKey)!;
      setBoundedCacheEntry(globalClientGlobalCache, globalKey, cached, MAX_CLIENT_GLOBAL_CACHE);
      session.markGlobalResolvedSync(globalKey);
      setGlobalLexicon(cached);
      return;
    }

    const computeSyncFallback = () => {
      const res = computeGlobalQuranLexicon(corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile);
      setBoundedCacheEntry(globalClientGlobalCache, globalKey, res, MAX_CLIENT_GLOBAL_CACHE);
      setGlobalLexicon(res);
    };

    // 2. Offload to Web Worker
    if (workerRef.current && corpus.length > 0) {
      const reqId = session.registerGlobalRequest(globalKey, true, computeSyncFallback);

      workerRef.current.postMessage({
        type: 'COMPUTE_GLOBAL',
        id: reqId,
        corpus,
        excludeStopwords,
        unifyLemmas,
        corpusId: cid,
        profile: resolvedProfile
      } as LexicalWorkerRequest);
    } else if (corpus.length > 0) {
      // 3. Fallback
      session.markGlobalResolvedSync(globalKey);
      computeSyncFallback();
    }
  }, [enableGlobalAtlas, globalKey, corpus, excludeStopwords, unifyLemmas, cid, resolvedProfile]);

  return {
    surahAnalysis,
    globalLexicon,
    isWorkerCalculating
  };
}

