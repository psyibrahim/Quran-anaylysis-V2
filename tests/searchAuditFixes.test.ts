import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  resetGlobalDotlessSearchConfig,
  setGlobalDotlessSearchConfig,
} from '../src/search';

const engine = getSharedSearchEngine();

test('1. Explicit dotlessSearch: false isolates metadata/label filters even when global dotless is enabled', () => {
  try {
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
    });

    // With explicit dotlessSearch: true, dotless glyph query 'ٮڡر' matches 'سورة البقرة'
    assert.equal(engine.isTextMatch('سورة البقرة', 'ٮڡر', { mode: 'orthographic', dotlessSearch: true }), true);
    // With explicit dotlessSearch: false, dotless glyph filter must NOT leak
    assert.equal(
      engine.isTextMatch('سورة البقرة', 'ٮڡر', {
        mode: 'orthographic',
        dotlessSearch: false,
      }),
      false
    );
    assert.equal(
      engine.isTextMatch('سورة البقرة', 'البقرة', {
        mode: 'orthographic',
        dotlessSearch: false,
      }),
      true
    );
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('2. groupAndClassifyMatches classifies dotless matches accurately without misleading alef labels', () => {
  const res = engine.search('سورة', {
    mode: 'orthographic',
    reading: 'hafs',
    dotlessSearch: {
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
    },
  });

  const grouped = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    reading: 'hafs',
    dotlessSearch: {
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
    },
  });

  const nushuz = grouped.forms.find(f => f.surfaceForm.includes('نُشُوزَهُن'));
  assert.ok(nushuz, 'Expected نُشُوزَهُنَّ to be found by dotless search for سورة');
  assert.ok(
    nushuz.scopeSummaryLabel.includes('بلا تنقيط'),
    `Expected dotless scope label, got: ${nushuz.scopeSummaryLabel}`
  );
  assert.equal(
    nushuz.reasonSummaryLabels.some(lbl => lbl.includes('توحيد الألفات')),
    false,
    `Did not expect misleading alef unification label, got: ${nushuz.reasonSummaryLabels.join(', ')}`
  );
  assert.equal(
    nushuz.reasonSummaryLabels.some(
      lbl => lbl.includes('تجريد النقاط') || lbl.includes('النون') || lbl.includes('بلا تنقيط')
    ),
    true,
    `Expected accurate dotless reason label, got: ${nushuz.reasonSummaryLabels.join(', ')}`
  );
});

test('3. matchesSurfaceFormFilter supports dotless glyphs when dotlessSearch is active', () => {
  assert.equal(
    matchesSurfaceFormFilter('يُوقِنُونَ', 'ىوڡٮ', {
      mode: 'orthographic',
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'reader_dotless',
        standaloneHamzaMode: 'distinct',
      },
    }),
    true
  );

  assert.equal(
    matchesSurfaceFormFilter('يُوقِنُونَ', 'ىوڡٮ', {
      mode: 'orthographic',
      dotlessSearch: false,
    }),
    false
  );
});

test('4. Unvocalized word-internal ءا (e.g. ءامنوا) matches Uthmani ءَامَنُوا while preserving word-final ءا spellings', () => {
  const hafsRes = engine.search('ءامنوا', {
    mode: 'orthographic',
    reading: 'hafs',
    dotlessSearch: false,
    orthographicRules: {
      unifyAlef: true,
      unifyHamzaSeats: false,
      unifyTaaMarbutaAndHaa: false,
      unifyAlifMaqsuraAndYaa: false,
      ignoreDiacriticsAndMarks: true,
      matchScope: 'partial',
    },
  });
  const warshRes = engine.search('ءامنوا', {
    mode: 'orthographic',
    reading: 'warsh',
    dotlessSearch: false,
    orthographicRules: {
      unifyAlef: true,
      unifyHamzaSeats: false,
      unifyTaaMarbutaAndHaa: false,
      unifyAlifMaqsuraAndYaa: false,
      ignoreDiacriticsAndMarks: true,
      matchScope: 'partial',
    },
  });
  const hafsAamanu = engine.search('آمنوا', {
    mode: 'orthographic',
    reading: 'hafs',
    dotlessSearch: false,
    orthographicRules: {
      unifyAlef: true,
      unifyHamzaSeats: false,
      unifyTaaMarbutaAndHaa: false,
      unifyAlifMaqsuraAndYaa: false,
      ignoreDiacriticsAndMarks: true,
      matchScope: 'partial',
    },
  });

  assert.equal(hafsRes.totalMatches, hafsAamanu.totalMatches);
  assert.ok(hafsRes.totalMatches >= 270, `Expected >=270 Hafs matches, got ${hafsRes.totalMatches}`);
  assert.ok(warshRes.totalMatches >= 270, `Expected >=270 Warsh matches, got ${warshRes.totalMatches}`);

  // Word-final ءا spellings must NOT collapse into آ
  for (const word of ['جزءا', 'سوءا', 'ردءا', 'رءا']) {
    const strictRes = engine.isTextMatch(word, word, {
      mode: 'orthographic',
      dotlessSearch: false,
      orthographicRules: {
        unifyAlef: false,
        unifyHamzaSeats: false,
        unifyTaaMarbutaAndHaa: false,
        unifyAlifMaqsuraAndYaa: false,
        ignoreDiacriticsAndMarks: true,
        matchScope: 'whole_word',
      },
    });
    const collapsedAlef = word.replace('ءا', 'آ');
    const falseCollapse = engine.isTextMatch(word, collapsedAlef, {
      mode: 'orthographic',
      dotlessSearch: false,
      orthographicRules: {
        unifyAlef: false,
        unifyHamzaSeats: false,
        unifyTaaMarbutaAndHaa: false,
        unifyAlifMaqsuraAndYaa: false,
        ignoreDiacriticsAndMarks: true,
        matchScope: 'whole_word',
      },
    });
    assert.equal(strictRes, true, `Expected ${word} to match itself`);
    assert.equal(falseCollapse, false, `Expected word-final ${word} NOT to collapse to ${collapsedAlef}`);
  }
});
