/**
 * Central Quranic Search Query Parser
 * Fixed deterministic rules (unified identically across 'orthographic' & 'mushaf_rasm'):
 * - Single token without '/'        -> 'single_word'
 * - Multiple words without '/'      -> 'phrase' (consecutive word sequence)
 * - Separated by '/'                -> 'multi_word' (independent queries; order & duplicates preserved)
 * - Empty segments around '/'       -> strictly rejected ('invalid', hasEmptySegments: true) with unified Arabic error in both modes
 * - Trailing-space boundary rule    -> trailing space on the full raw query activates 'ends_at_word_boundary':
 *                                      • without '/': sets top-level isTrailingSpaceTerminated: true & boundaryMode: 'ends_at_word_boundary'
 *                                      • with '/': spaces surrounding '/' are formatting-only (never trigger word boundary);
 *                                        only the last segment gets 'ends_at_word_boundary' when the full query ends with whitespace,
 *                                        while top-level boundaryMode: 'none' & isTrailingSpaceTerminated: false stay preserved
 */

import { ParsedSearchQuery, ParsedSearchTerm, SearchBoundaryMode, SearchMode } from './types';

export interface ParseSearchQueryOptions {
  mode?: SearchMode;
}

export function parseSearchQuery(
  rawInput: string,
  _options?: ParseSearchQueryOptions
): ParsedSearchQuery {
  const raw = rawInput ?? '';
  const trimmed = raw.trim();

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
    const queryEndsWithSpace = /\s$/.test(raw);
    const rawSegments = raw.split('/');
    const parsedSegments: ParsedSearchTerm[] = rawSegments.map((seg, idx) => {
      const term = seg.replace(/\s+/g, ' ').trim();
      const isLastSegment = idx === rawSegments.length - 1;
      const isTrailingSpaceTerminated = term.length > 0 && isLastSegment && queryEndsWithSpace;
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
        error:
          'صيغة البحث غير صالحة: لا يُسمح بوجود أجزاء فارغة في بداية الاستعلام أو نهايته أو بين الفواصل ( / ).',
      };
    }

    const kind =
      parsedSegments.length >= 2
        ? 'multi_word'
        : parsedSegments[0].term.includes(' ')
        ? 'phrase'
        : 'single_word';

    return {
      raw,
      trimmed,
      kind,
      terms: parsedSegments.map(e => e.term),
      parsedTerms: parsedSegments,
      termBoundaryModes: parsedSegments.map(e => e.boundaryMode),
      hasSlashSeparator: true,
      hasEmptySegments: false,
      isTrailingSpaceTerminated: false,
      boundaryMode: 'none',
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
    const queryEndsWithSpace = /\s$/.test(s);
    const segments = s.split('/');
    return segments
      .map((seg, idx) => {
        const base = seg.replace(/\s+/g, ' ').trim();
        const isLast = idx === segments.length - 1;
        return base.length > 0 && isLast && queryEndsWithSpace ? `${base} ` : base;
      })
      .join('/');
  }
  const base = s.replace(/\s+/g, ' ').trim();
  return base.length > 0 && /\s$/.test(s) ? `${base} ` : base;
}
