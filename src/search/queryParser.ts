/**
 * Central Quranic Search Query Parser
 * Fixed deterministic rules:
 * - Single token without '/'        -> 'single_word'
 * - Multiple words without '/'      -> 'phrase' (consecutive word sequence)
 * - Separated by '/'                -> 'multi_word' (independent queries; order & duplicates preserved)
 * - Empty segments around '/'       -> strictly rejected ('invalid') with clear Arabic error; zero partial search
 */

import { ParsedSearchQuery, SearchMode } from './types';

export interface ParseSearchQueryOptions {
  mode?: SearchMode;
}

export function parseSearchQuery(
  rawInput: string,
  options?: ParseSearchQueryOptions
): ParsedSearchQuery {
  const raw = rawInput ?? '';
  const trimmed = raw.trim();
  const mode: SearchMode = options?.mode ?? 'orthographic';

  if (!trimmed) {
    return {
      raw,
      trimmed: '',
      kind: 'empty',
      terms: [],
      hasSlashSeparator: false,
      isTrailingSpaceTerminated: false,
      boundaryMode: 'none',
    };
  }

  if (trimmed.includes('/')) {
    const rawParts = trimmed.split('/').map(part => part.replace(/\s+/g, ' ').trim());

    if (mode === 'mushaf_rasm') {
      const nonEmptyParts = rawParts.filter(part => part.length > 0);
      if (nonEmptyParts.length === 0) {
        return {
          raw,
          trimmed,
          kind: 'invalid',
          terms: [],
          hasSlashSeparator: true,
          hasEmptySegments: true,
          isTrailingSpaceTerminated: false,
          boundaryMode: 'none',
          error:
            'صيغة البحث غير صالحة: أدخل كلمة أو عبارة واحدة على الأقل مع الفاصل ( / ).',
        };
      }

      const kind =
        nonEmptyParts.length >= 2
          ? 'multi_word'
          : nonEmptyParts[0].includes(' ')
          ? 'phrase'
          : 'single_word';

      return {
        raw,
        trimmed,
        kind,
        terms: nonEmptyParts,
        hasSlashSeparator: true,
        hasEmptySegments: false,
        isTrailingSpaceTerminated: false,
        boundaryMode: 'none',
      };
    }

    const hasEmptySegments = rawParts.some(part => part.length === 0);

    if (hasEmptySegments) {
      return {
        raw,
        trimmed,
        kind: 'invalid',
        terms: [],
        hasSlashSeparator: true,
        hasEmptySegments: true,
        error: 'صيغة البحث غير صالحة: لا يُسمح بوجود أجزاء فارغة في بداية الاستعلام أو نهايته أو بين الفواصل ( / ).',
      };
    }

    const kind =
      rawParts.length >= 2
        ? 'multi_word'
        : rawParts[0].includes(' ')
        ? 'phrase'
        : 'single_word';

    return {
      raw,
      trimmed,
      kind,
      terms: rawParts,
      hasSlashSeparator: true,
      hasEmptySegments: false,
    };
  }

  const normalized = trimmed.replace(/\s+/g, ' ').trim();
  const isPhrase = normalized.includes(' ');
  const isTrailingSpaceTerminated = mode === 'mushaf_rasm' && /\s$/.test(raw);

  return {
    raw,
    trimmed: normalized,
    kind: isPhrase ? 'phrase' : 'single_word',
    terms: [normalized],
    hasSlashSeparator: false,
    ...(mode === 'mushaf_rasm'
      ? {
          isTrailingSpaceTerminated,
          boundaryMode: isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none',
        }
      : {}),
  };
}
