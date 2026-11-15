import quranCorpusKufiRaw from '../../data/quranCorpus.json';
import quranCorpusMadaniRaw from '../../data/madani/quranCorpus_madani.json';
import {
  CorePerformanceMeasurement,
  OrthographicPolicyConfig,
  Riwayah,
  WordFrequencyRepository,
} from './types';
import {
  buildGraphicRepository,
  buildOccurrenceRegistry,
  buildOrthographicRepository,
  previewOrthographicCollisions,
  RawSurahInput,
  WordFrequencyRepositoryCache,
} from './repositoryBuilder';
import {
  buildPolicyId,
  DEFAULT_CONSERVATIVE_POLICY,
} from './orthographicPolicy';

const sharedRegistryCache = new Map<Riwayah, ReturnType<typeof buildOccurrenceRegistry>>();
const sharedRepoCache = new WordFrequencyRepositoryCache();

export function getRawCorpusForRiwayah(riwayah: Riwayah): readonly RawSurahInput[] {
  return (riwayah === 'hafs'
    ? quranCorpusKufiRaw
    : quranCorpusMadaniRaw) as unknown as readonly RawSurahInput[];
}

export function getSharedOccurrenceRegistry(riwayah: Riwayah) {
  let reg = sharedRegistryCache.get(riwayah);
  if (!reg) {
    reg = buildOccurrenceRegistry(riwayah, getRawCorpusForRiwayah(riwayah));
    sharedRegistryCache.set(riwayah, reg);
  }
  return reg;
}

export function getSharedGraphicRepository(riwayah: Riwayah): WordFrequencyRepository {
  return sharedRepoCache.getGraphic(riwayah, () => getSharedOccurrenceRegistry(riwayah));
}

export function getSharedOrthographicRepository(
  riwayah: Riwayah,
  policy: OrthographicPolicyConfig = DEFAULT_CONSERVATIVE_POLICY
): WordFrequencyRepository {
  return sharedRepoCache.getOrthographic(riwayah, policy, () =>
    getSharedGraphicRepository(riwayah)
  );
}

export function getSharedRepositoryCache(): WordFrequencyRepositoryCache {
  return sharedRepoCache;
}

/**
 * قياس الأداء الفعلي على النص الكامل للرواية (حفص أو ورش)
 */
export function measureCorePerformance(riwayah: Riwayah): CorePerformanceMeasurement {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const raw = getRawCorpusForRiwayah(riwayah);

  const t0 = now();
  const registry = buildOccurrenceRegistry(riwayah, raw);
  const registryBuildMs = now() - t0;

  const t1 = now();
  const graphicRepo = buildGraphicRepository(registry);
  const graphicBuildMs = now() - t1;

  const t2 = now();
  const defaultOrthoRepo = buildOrthographicRepository(graphicRepo, DEFAULT_CONSERVATIVE_POLICY);
  const orthographicDefaultBuildMs = now() - t2;

  const aggressivePolicy: OrthographicPolicyConfig = {
    alefPolicy: 'all_alefs',
    hamzaSeatPolicy: 'merge_to_carrier_unsafe',
    taaMarbutaPolicy: 'unify_to_haa',
    yaaPolicy: 'unify_all',
    daggerAlifPolicy: 'contextual_alif',
    smallLettersPolicy: 'strip_terminal_sila_keep_medial',
  };

  const t3 = now();
  previewOrthographicCollisions(graphicRepo, DEFAULT_CONSERVATIVE_POLICY, aggressivePolicy);
  const collisionPreviewMs = now() - t3;

  const localCache = new WordFrequencyRepositoryCache();
  localCache.getOrthographic(riwayah, DEFAULT_CONSERVATIVE_POLICY, () => graphicRepo);

  const t4 = now();
  localCache.getOrthographic(riwayah, aggressivePolicy, () => graphicRepo);
  const orthographicRecomputeMs = now() - t4;

  const t5 = now();
  localCache.getOrthographic(riwayah, aggressivePolicy, () => graphicRepo);
  const cacheHitLookupMs = now() - t5;

  // ضمان الاحتفاظ بـ policyId مستعملاً
  void buildPolicyId(aggressivePolicy);

  return {
    riwayah,
    registryBuildMs: Number(registryBuildMs.toFixed(2)),
    graphicBuildMs: Number(graphicBuildMs.toFixed(2)),
    orthographicDefaultBuildMs: Number(orthographicDefaultBuildMs.toFixed(2)),
    collisionPreviewMs: Number(collisionPreviewMs.toFixed(2)),
    orthographicRecomputeMs: Number(orthographicRecomputeMs.toFixed(2)),
    cacheHitLookupMs: Number(cacheHitLookupMs.toFixed(4)),
    totalWords: registry.totalWords,
    graphicUniqueTypes: graphicRepo.uniqueKeysCount,
    orthographicDefaultUniqueTypes: defaultOrthoRepo.uniqueKeysCount,
  };
}
