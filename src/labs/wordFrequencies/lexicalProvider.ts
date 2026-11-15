import {
  LexicalLemmaLookupResult,
  LexicalLemmaProvider,
  WordOccurrence,
} from './types';

/**
 * واجهة المستوى المعجمي (Lexical / Lemma Level).
 * معطلة عمداً وبوضوح في المرحلة الحالية لعدم وجود مصدر معجمي قرآني موثق وكامل التغطية في المشروع،
 * ولمنع أي تخمين أو قواعد صرفية جزئية قد تضلل الباحث.
 */
export class DisabledLexicalLemmaProvider implements LexicalLemmaProvider {
  public readonly id = 'lexical-lemma-provider-disabled-v1';
  public readonly status = 'disabled_requires_verified_lexicon' as const;
  public readonly reason =
    'المستوى المعجمي معطل حالياً: لا يحتوي المشروع على معجم صرفي قرآني موثق وكامل التغطية موضعاً بموضع، ولن تُستخدم قواعد تخمينية أو جزئية.';

  isAvailable(): false {
    return false;
  }

  getLemmaForOccurrence(_occurrence: WordOccurrence): LexicalLemmaLookupResult {
    return {
      status: 'unavailable',
      lemma: null,
      resolution: 'unmapped',
      reason: this.reason,
    };
  }
}

export const DISABLED_LEXICAL_LEMMA_PROVIDER: LexicalLemmaProvider =
  new DisabledLexicalLemmaProvider();
