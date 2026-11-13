/**
 * Central Quranic Search Query Parser
 * Fixed deterministic rules:
 * - Single token without '/'        -> 'single_word'
 * - Multiple words without '/'      -> 'phrase' (consecutive word sequence)
 * - Separated by '/'                -> 'multi_word' (independent queries; order & duplicates preserved)
 * - Empty segments around '/'       -> strictly rejected ('invalid') with clear Arabic error; zero partial search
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

  return {
    raw,
    trimmed: normalized,
    kind: isPhrase ? 'phrase' : 'single_word',
    terms: [normalized],
    hasSlashSeparator: false,
  };
}
