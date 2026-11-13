/**
 * Central Quranic Search Query Parser
 * Fixed deterministic rules:
 * - Single token without '/'        -> 'single_word'
 * - Multiple words without '/'      -> 'phrase' (consecutive word sequence)
 * - Separated by '/'                -> 'multi_word' (independent queries; each segment may be a word or phrase)
 * - Empty segments around '/'       -> ignored if valid terms exist; rejected with clear error if zero valid terms remain
 */

import { ParsedSearchQuery } from './types';

export function parseSearchQuery(rawInput: string): ParsedSearchQuery {
  const raw = rawInput ?? '';
  const trimmed = raw.trim();

  if (!trimmed) {
    return {
      raw,
      trimmed: '',
      kind: 'empty',
      terms: [],
      hasSlashSeparator: false,
    };
  }

  if (trimmed.includes('/')) {
    const rawParts = trimmed.split('/').map(part => part.replace(/\s+/g, ' ').trim());
    const hasEmptySegments = rawParts.some(part => part.length === 0);
    const nonEmpty = rawParts.filter(part => part.length > 0);

    if (nonEmpty.length === 0) {
      return {
        raw,
        trimmed,
        kind: 'invalid',
        terms: [],
        hasSlashSeparator: true,
        hasEmptySegments: true,
        error: 'صيغة البحث غير مكتملة: أدخل كلمة أو عبارة صالحة بجانب الفاصل ( / ).',
      };
    }

    const uniqueTerms = Array.from(new Set(nonEmpty));
    const kind =
      uniqueTerms.length >= 2
        ? 'multi_word'
        : uniqueTerms[0].includes(' ')
        ? 'phrase'
        : 'single_word';

    return {
      raw,
      trimmed,
      kind,
      terms: uniqueTerms,
      hasSlashSeparator: true,
      hasEmptySegments,
    };
  }

  const normalized = trimmed.replace(/\s+/g, ' ').trim();
  const isPhrase = normalized.includes(' ');

  return {
    raw,
    trimmed: normalized,
    kind: isPhrase ? 'phrase' : 'single_word',
    terms: [normalized],
    hasSlashSeparator: false,
  };
}
