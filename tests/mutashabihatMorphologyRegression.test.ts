import { test, describe } from 'node:test';
import assert from 'node:assert';
import { 
  normalizeTokenConservative, 
  normalizeTokenExpanded, 
  normalizeTokenForComparison 
} from '../src/utils/mutashabihatDiff';
import { 
  stripCoordinationPrefix, 
  stemNounToken, 
  detectQuranicDual, 
  analyzeQuranWordToken 
} from '../src/utils/mutashabihatEngine';

describe('Quranic Mutashabihat - 4-Layer Architecture & Anti-Regression Suite', () => {

  // ==========================================
  // 1. اختبارات التصادم (Collision Tests)
  // ==========================================
  describe('1. Collision Prevention Suite (Conservative Normalization)', () => {
    test('فتنة / فتنه: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('فِتْنَةٌ');
      const normB = normalizeTokenConservative('فَتَنَهُ');
      assert.strictEqual(normA, 'فتنة');
      assert.strictEqual(normB, 'فتنه');
      assert.notStrictEqual(normA, normB, 'Noun with taa marbuta must NEVER equal verb + haa');
    });

    test('فئة / فيه: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('فِئَةٌ');
      const normB = normalizeTokenConservative('فِيهِ');
      assert.strictEqual(normA, 'فئة');
      assert.strictEqual(normB, 'فيه');
      assert.notStrictEqual(normA, normB, 'Noun with hamza on nabrah + taa marbuta must NEVER equal preposition + haa');
    });

    test('أمة / أمه: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('أُمَّةٌ');
      const normB = normalizeTokenConservative('أُمُّهُ');
      assert.strictEqual(normA, 'أمة');
      assert.strictEqual(normB, 'أمه');
      assert.notStrictEqual(normA, normB, 'أمة must never equal أمه');
    });

    test('رحمة / رحمه: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('رَحْمَةٌ');
      const normB = normalizeTokenConservative('رَحِمَهُ');
      assert.strictEqual(normA, 'رحمة');
      assert.strictEqual(normB, 'رحمه');
      assert.notStrictEqual(normA, normB, 'رحمة must never equal رحمه');
    });

    test('سُئل / سيل: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('سُئِلَ');
      const normB = normalizeTokenConservative('سَيْلَ');
      assert.strictEqual(normA, 'سئل');
      assert.strictEqual(normB, 'سيل');
      assert.notStrictEqual(normA, normB, 'سئل must preserve hamza on nabrah and never equal سيل');
    });

    test('كان / كأن: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('كَانَ');
      const normB = normalizeTokenConservative('كَأَنَّ');
      assert.strictEqual(normA, 'كان');
      assert.strictEqual(normB, 'كأن');
      assert.notStrictEqual(normA, normB, 'كان must never equal كأن');
    });

    test('بدا / بدأ: Must never collide in conservative layer', () => {
      const normA = normalizeTokenConservative('بَدَا');
      const normB = normalizeTokenConservative('بَدَأَ');
      assert.strictEqual(normA, 'بدا');
      assert.strictEqual(normB, 'بدأ');
      assert.notStrictEqual(normA, normB, 'بدا must never equal بدأ');
    });

    test('وراءكم: Must preserve single hamza without generating double alif', () => {
      const norm = normalizeTokenConservative('وَرَاءَكُمْ');
      assert.strictEqual(norm, 'وراءكم');
      assert.notStrictEqual(norm, 'ورااكم', 'Must never convert standalone hamza on line to second alif');
    });
  });

  // ==========================================
  // 2. اختبارات البادئات (Prefix Tests)
  // ==========================================
  describe('2. Prefix & Coordination Stripping Protection Suite', () => {
    test('Radical Waw words: MUST NOT be stripped', () => {
      const radicalWawWords = [
        { word: 'وَالِدِهِۦ', expected: 'والده' },
        { word: 'وَالِدَيْنِ', expected: 'والدين' },
        { word: 'وَالِدٍ', expected: 'والد' },
        { word: 'وَادٍ', expected: 'واد' },
        { word: 'وَهَنَ', expected: 'وهن' },
        { word: 'وُجُوهٌ', expected: 'وجوه' },
        { word: 'وَدُودٌ', expected: 'ودود' },
        { word: 'وُعُود', expected: 'وعود' }
      ];

      for (const item of radicalWawWords) {
        const norm = normalizeTokenConservative(item.word);
        const stripped = stripCoordinationPrefix(norm);
        assert.strictEqual(stripped, item.expected, `${item.word} must preserve its radical waw`);
        assert.ok(!stripped.startsWith('الده') && !stripped.startsWith('الدين'), `${item.word} must not lose initial waw`);
      }
    });

    test('Radical Fa words: MUST NOT be stripped', () => {
      const radicalFaWords = [
        { word: 'فَوَٰكِهُ', expected: 'فواكه' },
        { word: 'فَاسِقٌ', expected: 'فاسق' },
        { word: 'فِتْنَةٌ', expected: 'فتنة' },
        { word: 'فَاطِرِ', expected: 'فاطر' }
      ];

      for (const item of radicalFaWords) {
        const norm = normalizeTokenConservative(item.word);
        const stripped = stripCoordinationPrefix(norm);
        assert.strictEqual(stripped, item.expected, `${item.word} must preserve its radical fa`);
      }
    });

    test('Legitimate coordinated words with definite article: MUST be stripped', () => {
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('وَٱلشَّمْسِ')), 'الشمس');
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('وَٱلْأَرْضِ')), 'الأرض');
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('فَٱلْمُدَبِّرَٰتِ')), 'المدبرات');
    });

    test('Legitimate coordinated particles: MUST be stripped cleanly', () => {
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('وَٱلَّذِينَ')), 'الذين');
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('وَهُوَ')), 'هو');
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('فَإِذَا')), 'إذا');
      assert.strictEqual(stripCoordinationPrefix(normalizeTokenConservative('وَإِن')), 'إن');
    });
  });

  // ==========================================
  // 3. اختبارات النهايات (Suffix & Stemming Tests)
  // ==========================================
  describe('3. Suffix Stemming Protection Suite (verbs, names, broken plurals, numerals, radical nun)', () => {
    test('Five Verbs (الأفعال الخمسة): MUST NEVER have waaw al-jamaah stripped', () => {
      const verbs = ['يَعْلَمُونَ', 'يَقُولُونَ', 'يُؤْمِنُونَ', 'تَتَّقُونَ', 'يَشْعُرُونَ'];
      for (const v of verbs) {
        const norm = normalizeTokenConservative(v);
        const stemmed = stemNounToken(norm);
        assert.strictEqual(stemmed, norm, `Verb ${v} must NEVER have subject pronoun stripped`);
      }
    });

    test('Proper names: MUST NEVER be truncated', () => {
      const names = ['هَٰرُونَ', 'وَهَٰرُونَ', 'فِرْعَوْنَ', 'لِفِرْعَوْنَ', 'قَٰرُونَ'];
      for (const name of names) {
        const norm = normalizeTokenConservative(name);
        const stemmed = stemNounToken(norm);
        assert.notStrictEqual(stemmed, 'هار', 'هارون must never become هار');
        assert.notStrictEqual(stemmed, 'لفرع', 'لفرعون must never become لفرع');
        assert.notStrictEqual(stemmed, 'فرع', 'فرعون must never become فرع');
      }
    });

    test('Broken plurals: MUST NEVER be stemmed as sound plurals', () => {
      const broken = ['مَسَٰكِين', 'وَٱلْمَسَٰكِينِ', 'شَيَٰطِين', 'ٱلشَّيَٰطِينِ'];
      for (const b of broken) {
        const norm = normalizeTokenConservative(b);
        const stemmed = stemNounToken(norm);
        assert.notStrictEqual(stemmed, 'المسك', 'والمساكين must never become المسك');
        assert.notStrictEqual(stemmed, 'شيط', 'شياطين must never become شيط');
      }
    });

    test('Radical nun words: MUST NEVER have nun stripped', () => {
      const radNun = ['غِسْلِينٍ', 'يَقْطِينٍ', 'حَنِينٍ', 'مُبِينٌ', 'مَهِينٌ'];
      for (const r of radNun) {
        const norm = normalizeTokenConservative(r);
        const stemmed = stemNounToken(norm);
        assert.notStrictEqual(stemmed, 'غسل', 'غسلين must never become غسل');
        assert.notStrictEqual(stemmed, 'يقط', 'يقطين must never become يقط');
      }
    });

    test('Decade numerals: MUST NEVER be stemmed to base numeral', () => {
      const numerals = ['عِشْرُونَ', 'عِشْرِينَ', 'ثَلَٰثُونَ', 'ثَلَٰثِينَ', 'أَرْبَعُونَ', 'أَرْبَعِينَ'];
      for (const n of numerals) {
        const norm = normalizeTokenConservative(n);
        const stemmed = stemNounToken(norm);
        assert.strictEqual(stemmed, norm, `Decade numeral ${n} must remain preserved`);
      }
    });

    test('Sound masculine plurals: Unify case safely without destroying root', () => {
      const m1 = stemNounToken(normalizeTokenConservative('ٱلْمُفْلِحُونَ'));
      const m2 = stemNounToken(normalizeTokenConservative('ٱلْمُفْلِحِينَ'));
      assert.strictEqual(m1, 'المفلح');
      assert.strictEqual(m2, 'المفلح');
      assert.strictEqual(m1, m2);

      const s1 = stemNounToken(normalizeTokenConservative('ٱلصَّٰبِـُٔونَ'));
      const s2 = stemNounToken(normalizeTokenConservative('ٱلصَّٰبِـِٔينَ'));
      assert.strictEqual(s1, 'الصابئ');
      assert.strictEqual(s2, 'الصابئ');
      assert.strictEqual(s1, s2);
    });
  });

  // ==========================================
  // 4. اختبارات المثنى (Dual Detection & Protection)
  // ==========================================
  describe('4. Systematic Dual Recognition & Protection Suite', () => {
    test('Nominative duals (ان): Recognized as dual and protected', () => {
      const nomDuals = ['العينان', 'رجلان', 'الجنتان', 'اثنان', 'اثنتان', 'ساحران', 'فئتان'];
      for (const d of nomDuals) {
        const det = detectQuranicDual(d);
        assert.strictEqual(det.isDual, true, `${d} must be detected as dual`);
        const stemmed = stemNounToken(d);
        assert.strictEqual(stemmed, d, `${d} must never be stemmed`);
      }
    });

    test('Oblique duals (ين): Recognized as dual and protected from plural stemming', () => {
      const oblDuals = ['العينين', 'رجلين', 'الجنتين', 'اثنين', 'اثنتين', 'البحرين', 'الوالدين', 'مرتين'];
      for (const d of oblDuals) {
        const det = detectQuranicDual(d);
        assert.strictEqual(det.isDual, true, `${d} must be detected as dual`);
        const stemmed = stemNounToken(d);
        assert.strictEqual(stemmed, d, `${d} must never be stemmed to singular`);
        assert.notStrictEqual(stemmed, 'الوالد', 'الوالدين must never become الوالد');
        assert.notStrictEqual(stemmed, 'مرت', 'مرتين must never become مرت');
      }
    });

    test('Construct duals & dual pronouns: Correctly identified', () => {
      const constructDuals = ['كلاهما', 'كلتاهما', 'كليهما', 'كلتيهما', 'يدا', 'يديه'];
      for (const c of constructDuals) {
        const det = detectQuranicDual(c);
        assert.strictEqual(det.isDual, true, `${c} must be detected as dual construct/pronoun`);
      }
    });
  });

  // ==========================================
  // 5. اختبارات الطبقات الأربع (4-Layer Token Architecture)
  // ==========================================
  describe('5. Four-Layer Token Architecture & Integrity Guarantees', () => {
    test('Token produces distinct 4 layers with non-destructive guarantees', () => {
      const analysis = analyzeQuranWordToken('فِتْنَةٌ');
      assert.strictEqual(analysis.raw, 'فِتْنَةٌ', 'Layer 1: raw must remain untouched');
      assert.strictEqual(analysis.conservative, 'فتنة', 'Layer 2: conservative preserves taa marbuta');
      assert.strictEqual(analysis.expanded, 'فتنه', 'Layer 3: expanded allows exploratory search');
      assert.ok(analysis.morphology, 'Layer 4: morphology layer present');
      assert.strictEqual(analysis.morphology.confidence, 'unmodified');
    });

    test('Attached pronouns are recorded in morphology without modifying comparison key', () => {
      const analysis = analyzeQuranWordToken('أَبْنَاءَكُمْ');
      assert.strictEqual(analysis.conservative, 'أبناءكم', 'Comparison key retains attached pronoun');
      assert.ok(analysis.morphology.attachedPronouns.includes('كم'), 'Pronoun كم is recorded in morphology');
    });

    test('Expanded normalization cannot override conservative comparison', () => {
      const normCons1 = normalizeTokenConservative('فِئَةٌ');
      const normCons2 = normalizeTokenConservative('فِيهِ');
      assert.notStrictEqual(normCons1, normCons2, 'Conservative layer maintains distinction');

      const exp1 = normalizeTokenExpanded('فِئَةٌ').normalized;
      const exp2 = normalizeTokenExpanded('فِيهِ').normalized;
      assert.strictEqual(exp1, exp2, 'Expanded layer permits fuzzy match for search only');
      assert.ok(normalizeTokenForComparison('فِئَةٌ') !== normalizeTokenForComparison('فِيهِ'), 'Engine default uses conservative layer');
    });
  });

});
