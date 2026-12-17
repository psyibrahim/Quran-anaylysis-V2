/**
 * Central Quranic Search Query Parser
 * Fixed deterministic rules:
 * - Single token without '/'        -> 'single_word'
 * - Multiple words without '/'      -> 'phrase' (consecutive word sequence)
 * - Separated by '/'                -> 'multi_word' (independent queries; order & duplicates preserved)
 * - Empty segments around '/'       -> strictly rejected ('invalid') with clear Arabic error; zero partial search
 */

import { ParsedSearchQuery, ParsedSearchTerm, SearchBoundaryMode, SearchMode } from './types';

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
      parsedTerms: [],
      termBoundaryModes: [],
      hasSlashSeparator: false,
      isTrailingSpaceTerminated: false,
      boundaryMode: 'none',
    };
  }

  if (trimmed.includes('/')) {
    const rawSegments = raw.split('/');
    const parsedSegments: ParsedSearchTerm[] = rawSegments.map(seg => {
      const term = seg.replace(/\s+/g, ' ').trim();
      const isTrailingSpaceTerminated = term.length > 0 && /\s$/.test(seg);
      const boundaryMode: Exclude<SearchBoundaryMode, 'whole_word'> = isTrailingSpaceTerminated
        ? 'ends_at_word_boundary'
        : 'none';
      return {
        raw: seg,
        term,
        isTrailingSpaceTerminated,
        boundaryMode,
      };
    });

    if (mode === 'mushaf_rasm') {
      const nonEmptyEntries = parsedSegments.filter(entry => entry.term.length > 0);
      if (nonEmptyEntries.length === 0) {
        return {
          raw,
          trimmed,
          kind: 'invalid',
          terms: [],
          parsedTerms: [],
          termBoundaryModes: [],
          hasSlashSeparator: true,
          hasEmptySegments: true,
          isTrailingSpaceTerminated: false,
          boundaryMode: 'none',
          error:
            'صيغة البحث غير صالحة: أدخل كلمة أو عبارة واحدة على الأقل مع الفاصل ( / ).',
        };
      }

      const kind =
        nonEmptyEntries.length >= 2
          ? 'multi_word'
          : nonEmptyEntries[0].term.includes(' ')
          ? 'phrase'
          : 'single_word';
      const allTrailing = nonEmptyEntries.every(e => e.isTrailingSpaceTerminated);

      return {
        raw,
        trimmed,
        kind,
        terms: nonEmptyEntries.map(e => e.term),
        parsedTerms: nonEmptyEntries,
        termBoundaryModes: nonEmptyEntries.map(e => e.boundaryMode),
        hasSlashSeparator: true,
        hasEmptySegments: false,
        isTrailingSpaceTerminated: allTrailing,
        boundaryMode: allTrailing ? 'ends_at_word_boundary' : 'none',
      };
    }

    const hasEmptySegments = parsedSegments.some(entry => entry.term.length === 0);

    if (hasEmptySegments) {
      return {
        raw,
        trimmed,
        kind: 'invalid',
        terms: [],
        parsedTerms: [],
        termBoundaryModes: [],
        hasSlashSeparator: true,
        hasEmptySegments: true,
        isTrailingSpaceTerminated: false,
        boundaryMode: 'none',
        error: 'صيغة البحث غير صالحة: لا يُسمح بوجود أجزاء فارغة في بداية الاستعلام أو نهايته أو بين الفواصل ( / ).',
      };
    }

    const kind =
      parsedSegments.length >= 2
        ? 'multi_word'
        : parsedSegments[0].term.includes(' ')
        ? 'phrase'
        : 'single_word';
    const allTrailing = parsedSegments.every(e => e.isTrailingSpaceTerminated);

    return {
      raw,
      trimmed,
      kind,
      terms: parsedSegments.map(e => e.term),
      parsedTerms: parsedSegments,
      termBoundaryModes: parsedSegments.map(e => e.boundaryMode),
      hasSlashSeparator: true,
      hasEmptySegments: false,
      isTrailingSpaceTerminated: allTrailing,
      boundaryMode: allTrailing ? 'ends_at_word_boundary' : 'none',
    };
  }

  const normalized = trimmed.replace(/\s+/g, ' ').trim();
  const isPhrase = normalized.includes(' ');
  const isTrailingSpaceTerminated = /\s$/.test(raw);
  const boundaryMode: Exclude<SearchBoundaryMode, 'whole_word'> = isTrailingSpaceTerminated
    ? 'ends_at_word_boundary'
    : 'none';

  return {
    raw,
    trimmed: normalized,
    kind: isPhrase ? 'phrase' : 'single_word',
    terms: [normalized],
    parsedTerms: [
      {
        raw,
        term: normalized,
        isTrailingSpaceTerminated,
        boundaryMode,
      },
    ],
    termBoundaryModes: [boundaryMode],
    hasSlashSeparator: false,
    isTrailingSpaceTerminated,
    boundaryMode,
  };
}

export function normalizeQueryWhitespacePreservingBoundaries(input: string): string {
  const s = input ?? '';
  if (s.includes('/')) {
    return s
      .split('/')
      .map(seg => {
        const base = seg.replace(/\s+/g, ' ').trim();
        return base.length > 0 && /\s$/.test(seg) ? `${base} ` : base;
      })
      .join('/');
  }
  const base = s.replace(/\s+/g, ' ').trim();
  return base.length > 0 && /\s$/.test(s) ? `${base} ` : base;
}
