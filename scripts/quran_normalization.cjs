/**
 * Unified Quranic Normalization & Statistical Pipeline Utility
 * 
 * Implements the layered architecture:
 * Layer 1: Raw Layer (Uthmani authentic text)
 * Layer 2: Graphemic / Orthographic Layer (Display / Reading / Orthography)
 * Layer 3: Normalized 28-Letter Layer (Deterministic letter counting)
 * Layer 4: Word Token Layer (Academic word count and vocabulary diversity)
 * Layer 5: Statistical Datasets (PCA, Cosine Similarity, Groups)
 * Layer 6: Runtime Consumption
 * 
 * Shared across all dataset generation scripts to prevent logic drift.
 */

const ARABIC_LETTERS = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 
  'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 
  'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

const LETTER_NAMES = {
  'ا': 'ألف', 'ب': 'باء', 'ت': 'تاء', 'ث': 'ثاء', 'ج': 'جيم',
  'ح': 'حاء', 'خ': 'خاء', 'د': 'دال', 'ذ': 'ذال', 'ر': 'راء',
  'ز': 'زاي', 'س': 'سين', 'ش': 'شين', 'ص': 'صاد', 'ض': 'ضاد',
  'ط': 'طاء', 'ظ': 'ظاء', 'ع': 'عين', 'غ': 'غين', 'ف': 'فاء',
  'ق': 'قاف', 'ك': 'كاف', 'ل': 'لام', 'م': 'ميم', 'ن': 'نون',
  'ه': 'هاء', 'و': 'واو', 'ي': 'ياء'
};

/**
 * Layer 3 Pre-processing:
 * Strips recitation Silah signs on pronoun Haa and plural Meem (صلة هاء الكناية وميم الجمع)
 * at word boundaries while preserving internal small letters (e.g., Dawud دَاوُۥدَ, yastawoona يَسْتَوُۥنَ,
 * yastahyi يَسْتَحْىِۦٓ, fee فِے).
 */
function prepareAyahForLetters(text) {
  if (!text) return '';
  return text.replace(/([مهـ][\u064B-\u065F]*)[\u06E5\u06E6][\u0653]*(\s|[\u06D6-\u06ED\u06DF-\u06E4\u0610-\u061A]|$)/g, '$1$2');
}

const DATA_PIPELINE_VERSION = '1.0.0';

/**
 * Layer 3 Letter Normalizer:
 * Maps any single Arabic character to its standard 28-letter canonical equivalent,
 * or returns null for non-letters (diacritics, signs, pauses, tatweel, numbers, and dagger alif U+0670).
 */
function normalizeArabicChar(char) {
  // Alif and Hamza family (note: dagger alif U+0670 is a superscript diacritic mark and produces no letter unit)
  // C-01: this pipeline MUST mirror BASELINE_STANDARD_PROFILE exactly:
  //   ء / أ / إ / آ / ٱ / ٲ / ٳ -> alif
  //   ئ -> yaa, ؤ -> waw (hamza by seat), ى -> yaa
  // Letter reassignment remains a runtime researcher freedom through custom profiles.
  if (char === 'ئ' || char === 'ى') return 'ي';
  if (char === 'ؤ') return 'و';
  if (['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء', 'ٲ', 'ٳ'].includes(char)) {
    return 'ا';
  }
  // Taa Marbuta
  if (char === 'ة') return 'ت';
  // Small subscript/superscript letters representing genuine letters in text (e.g., Dawud, Warsh Yaa)
  if (['ے', 'ۦ', '\u06E6', '\u06E7', '\u06CE', '\u06CD'].includes(char)) return 'ي';
  if (['ۥ', '\u06E5'].includes(char)) return 'و';
  // Standard consonants
  if (ARABIC_LETTERS.includes(char)) return char;
  return null;
}

/**
 * Layer 3 Counter:
 * Deterministically counts the 28 Arabic letters in any Quranic text.
 */
function countLetters(text) {
  const prep = prepareAyahForLetters(text);
  const counts = {};
  ARABIC_LETTERS.forEach(l => counts[l] = 0);
  let total = 0;

  for (const ch of prep) {
    const norm = normalizeArabicChar(ch);
    if (norm && counts[norm] !== undefined) {
      counts[norm]++;
      total++;
    }
  }

  const percentages = {};
  ARABIC_LETTERS.forEach(l => {
    percentages[l] = total > 0 ? Number(((counts[l] / total) * 100).toFixed(2)) : 0;
  });

  return { counts, total, percentages };
}

/**
 * Extracts diacritics & vocalization marks for statistical analysis
 */
function extractDiacritics(text) {
  const diacritics = {
    fatha: 0,
    damma: 0,
    kasra: 0,
    sukun: 0,
    tanweenFath: 0,
    tanweenDamm: 0,
    tanweenKasr: 0,
    shaddah: 0,
    maddah: 0
  };

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x064E) diacritics.fatha++;
    else if (code === 0x064F) diacritics.damma++;
    else if (code === 0x0650) diacritics.kasra++;
    else if (code === 0x0652) diacritics.sukun++;
    else if (code === 0x064B || code === 0x0657) diacritics.tanweenFath++;
    else if (code === 0x064C || code === 0x065E) diacritics.tanweenDamm++;
    else if (code === 0x064D || code === 0x0656) diacritics.tanweenKasr++;
    else if (code === 0x0651) diacritics.shaddah++;
    else if (code === 0x0653 || code === 0x0654 || code === 0x0655 || code === 0x0670) diacritics.maddah++;
  }

  const total = Object.values(diacritics).reduce((a, b) => a + b, 0);
  return { ...diacritics, total };
}

/**
 * Layer 2 Graphemic / Plain Text Cleaner:
 * Removes tashkeel, Quranic pauses, and annotation signs.
 */
function cleanPlainArabic(text) {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا') // Hamzat Wasl -> Alif
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '') // Tatweel
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Layer 2 Simple Reading Text for Warsh / Madani:
 */
function toSimpleMadani(text) {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Layer 4 Word Tokenizer:
 * Extracts clean word tokens from an ayah.
 */
function extractAyahWords(cleanAyahPlain) {
  if (!cleanAyahPlain) return [];
  return cleanAyahPlain.split(/\s+/).filter(w => w.length > 0 && /[\u0621-\u064A]/.test(w));
}

/**
 * Extracts genuine Arabic word tokens from raw Quranic text,
 * excluding standalone waqf signs, verse digits, and ornamental markers.
 */
function extractGenuineQuranWords(rawText) {
  if (!rawText) return [];
  const cleaned = rawText
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»]/g, ' ')
    .trim();
  return cleaned
    .split(/\s+/)
    .filter(w => /[\u0621-\u064A\u0671\u0670\u06D2]/.test(w));
}

const MUQATTAAT_PHONETIC = {
  'الم': { rawiy: 'م', ending: 'ـِيم' },
  'طسم': { rawiy: 'م', ending: 'ـِيم' },
  'حم': { rawiy: 'م', ending: 'ـِيم' },
  'يس': { rawiy: 'ن', ending: 'ـِين' },
  'طس': { rawiy: 'ن', ending: 'ـِين' },
  'طه': { rawiy: 'ا', ending: 'ـَا' },
  'الر': { rawiy: 'ا', ending: 'ـَا' },
  'المر': { rawiy: 'ا', ending: 'ـَا' },
  'المص': { rawiy: 'د', ending: 'ـَاد' },
  'كهيعص': { rawiy: 'د', ending: 'ـَاد' },
  'عسق': { rawiy: 'ف', ending: 'ـَاف' },
  'ص': { rawiy: 'د', ending: 'ـَاد' },
  'ق': { rawiy: 'ف', ending: 'ـَاف' },
  'ن': { rawiy: 'ن', ending: 'ـُون' },
};
const HAMZA_SET = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'آ']);

/**
 * Ayah rhyme / ending classifier (Fawasil al-Ayat):
 * Matches src/utils/verseEndings.ts Level 2 phonetic classification exactly.
 */
function extractVerseEnding(rawText) {
  const words = extractGenuineQuranWords(rawText);
  if (words.length === 0) return 'غير مصنف';
  const rawLastWord = words[words.length - 1];

  const strippedForMuq = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06ED\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/\u0671/g, 'ا');
  const bareNoShort = strippedForMuq.replace(/[\u064B-\u065F\u0670]/g, '');
  const hasShortOrTanween = /[\u064B-\u0650\u0652\u0656\u0657\u065E\u0670]/.test(strippedForMuq);

  if (!hasShortOrTanween && MUQATTAAT_PHONETIC[bareNoShort]) {
    return MUQATTAAT_PHONETIC[bareNoShort].ending;
  }

  let s = rawLastWord
    .replace(/[\u06DD\u06DE\uFD3E\uFD3F0-9\u0660-\u0669\u06F0-\u06F9()[\]«»\u06D6-\u06DC\u06E9\u06E0\u06DF\u06E1\u06E3\u06E4\u06E7\u06E8\u06EA-\u06EC\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/\u06D2/g, 'ي')
    .replace(/[\u06E5\u06E6][\u0653]*$/g, '')
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    .replace(/[\u0654\u0655]/g, 'ء');

  // Require explicit tanween fath (\u064B / \u0657) or fatha+iqlab meem; never match bare ى
  const hasFinalTanweenFath =
    /[\u064B\u0657][\u06E2\u06ED\u0653]*[ا\u0670ى]?$|[ا\u0670ى][\u064B\u0657][\u06E2\u06ED]*$|\u064E[\u06E2\u06ED][ا\u0670ى]?$/.test(s);

  s = s
    .replace(/[\u06E2\u06ED\u0653]/g, '')
    .replace(/ى[\u064B-\u065F]*\u0670/g, 'ى')
    .replace(/ي[\u064B-\u065F]*\u0670$/g, 'ى')
    .replace(/\u0670/g, 'ا');

  const units = [];
  for (const ch of s) {
    if (/[\u0621-\u064A]/.test(ch)) {
      units.push({ ch, shaddah: false, fatha: false, damma: false, kasra: false, sukun: false });
    } else if (units.length > 0) {
      const u = units[units.length - 1];
      if (ch === '\u0651') u.shaddah = true;
      else if (ch === '\u064E') u.fatha = true;
      else if (ch === '\u064F') u.damma = true;
      else if (ch === '\u0650') u.kasra = true;
      else if (ch === '\u0652') u.sukun = true;
    }
  }

  if (units.length === 0) return 'غير مصنف';

  if (units.length >= 2) {
    const lastU = units[units.length - 1];
    const penU = units[units.length - 2];
    if (lastU.ch === 'ي' && !lastU.shaddah && !lastU.fatha && !lastU.damma && !lastU.kasra && penU.fatha) {
      lastU.ch = 'ى';
    }
    if (lastU.ch === 'ى' && (penU.kasra || lastU.shaddah || lastU.fatha || lastU.damma)) {
      lastU.ch = 'ي';
    }
  }

  const plainBare = units.map(u => u.ch).join('');
  const normC = ch => (HAMZA_SET.has(ch) ? 'ء' : ch);
  const last = units[units.length - 1];
  const pen = units.length >= 2 ? units[units.length - 2] : null;
  const prePen = units.length >= 3 ? units[units.length - 3] : null;

  if (last.ch === 'ة') return 'ـَة';

  if (hasFinalTanweenFath) {
    if (last.ch === 'ى') return 'ـًى';
    if (last.ch === 'ا' && pen) {
      return `ـ${normC(pen.ch)}${pen.shaddah ? '\u0651' : ''}ًا`;
    }
    if (HAMZA_SET.has(last.ch)) return 'ـءًا';
    return `ـ${normC(last.ch)}ًا`;
  }

  if (last.ch === 'ى') return 'ـَى';

  if (last.ch === 'ا') {
    if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra && !pen.sukun) return 'ـُوا';
    if (pen && pen.ch === 'ه') return 'ـهَا';
    if (pen) return `ـ${normC(pen.ch)}${pen.shaddah ? '\u0651' : ''}َا`;
    return 'ـَا';
  }

  if (last.ch === 'ي') {
    if (last.shaddah) return 'ـِيّ';
    return 'ـِي';
  }

  if (last.ch === 'ه') {
    // Implicit long Alif in Lafz al-Jalalah (لِّلَّهِ / ٱللَّهِ / لِّلهِ) -> ـَاه at pause
    if (plainBare === 'لله' || plainBare.endsWith('الله')) return 'ـَاه';
    if (pen && pen.ch === 'ي' && pen.fatha && !last.damma && !last.kasra) return 'ـيَهْ';
    if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.damma) return 'ـُوه';
      if (pen.sukun || prePen?.fatha) return 'ـَوْه';
      return 'ـوه';
    }
    if (pen && pen.ch === 'ي' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
      if (!pen.sukun && prePen?.kasra) return 'ـِيه';
      if (pen.sukun || prePen?.fatha) return 'ـَيْه';
      return 'ـيه';
    }
    if (pen && pen.ch === 'ا') return 'ـَاه';
    const v = pen?.kasra ? '\u0650' : pen?.damma ? '\u064F' : pen?.fatha ? '\u064E' : '';
    return `ـ${v}ه`;
  }

  if (last.ch === 'م' && pen && (pen.ch === 'ه' || pen.ch === 'ك')) {
    if (pen.ch === 'ه') return `ـه${pen.kasra ? '\u0650' : '\u064F'}مْ`;
    return 'ـكُمْ';
  }

  const coda = normalizeCoda(last.ch);
  function normalizeCoda(ch) { return normC(ch); }
  const sh = last.shaddah ? '\u0651' : '';

  if (pen && pen.ch === 'ا') return `ـَا${coda}${sh}`;
  if (pen && pen.ch === 'و' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
    const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.damma;
    const isMadd = !pen.sukun && !!prePen?.damma;
    return isLeen ? `ـَوْ${coda}${sh}` : isMadd ? `ـُو${coda}${sh}` : `ـو${coda}${sh}`;
  }
  if (pen && pen.ch === 'ي' && !pen.shaddah && !pen.fatha && !pen.damma && !pen.kasra) {
    const isLeen = (pen.sukun || !!prePen?.fatha) && !prePen?.kasra;
    const isMadd = !pen.sukun && !!prePen?.kasra;
    return isLeen ? `ـَيْ${coda}${sh}` : isMadd ? `ـِي${coda}${sh}` : `ـي${coda}${sh}`;
  }

  if (pen?.sukun) {
    const preV = prePen?.kasra ? '\u0650' : prePen?.damma ? '\u064F' : prePen?.fatha ? '\u064E' : '';
    return preV ? `ـ${preV}ـ\u0652${coda}${sh}` : `ـْ${coda}${sh}`;
  }

  const pv = pen?.kasra ? '\u0650' : pen?.damma ? '\u064F' : pen?.fatha ? '\u064E' : '';
  return `ـ${pv}${coda}${sh}`;
}

/**
 * Standard Cosine Similarity between two numeric vectors
 */
function cosineSimilarity(vecA, vecB) {
  const EPSILON = 1e-12;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(vecA.length, vecB.length);
  for (let i = 0; i < len; i++) {
    const a = vecA[i] || 0;
    const b = vecB[i] || 0;
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA < EPSILON || normB < EPSILON) return 0;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < EPSILON) return 0;
  const sim = dotProduct / denom;
  return Math.max(0, Math.min(1, sim));
}

/**
 * Exact Jacobi PCA for 2D projection
 */
function computePCA2D(vectors) {
  const n = vectors.length;
  const d = vectors[0].length;

  const means = Array(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) means[j] += vectors[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  const centered = vectors.map(row => row.map((val, j) => val - means[j]));
  const cov = Array(d).fill(0).map(() => Array(d).fill(0));
  for (let j = 0; j < d; j++) {
    for (let k = 0; k < d; k++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += centered[i][j] * centered[i][k];
      cov[j][k] = sum / (n - 1);
    }
  }

  // Jacobi Eigenvalue Algorithm
  function jacobi(A, maxIter = 100) {
    const size = A.length;
    let V = Array(size).fill(0).map((_, i) => {
      const row = Array(size).fill(0);
      row[i] = 1;
      return row;
    });
    let D = A.map(r => [...r]);

    for (let iter = 0; iter < maxIter; iter++) {
      let maxVal = 0, p = 0, q = 1;
      for (let i = 0; i < size; i++) {
        for (let j = i + 1; j < size; j++) {
          if (Math.abs(D[i][j]) > maxVal) {
            maxVal = Math.abs(D[i][j]);
            p = i;
            q = j;
          }
        }
      }
      if (maxVal < 1e-9) break;

      const diff = D[q][q] - D[p][p];
      let t;
      if (Math.abs(D[p][q]) < Math.abs(diff) * 1e-15) {
        t = D[p][q] / diff;
      } else {
        const phi = diff / (2 * D[p][q]);
        t = 1 / (Math.abs(phi) + Math.sqrt(phi * phi + 1));
        if (phi < 0) t = -t;
      }
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      const tau = s / (1 + c);

      const temp = D[p][q];
      D[p][q] = 0;
      D[p][p] -= t * temp;
      D[q][q] += t * temp;

      for (let i = 0; i < p; i++) {
        const g = D[i][p], h = D[i][q];
        D[i][p] = g - s * (h + g * tau);
        D[i][q] = h + s * (g - h * tau);
      }
      for (let i = p + 1; i < q; i++) {
        const g = D[p][i], h = D[i][q];
        D[p][i] = g - s * (h + g * tau);
        D[p][q] = 0;
        D[i][q] = h + s * (g - h * tau);
      }
      for (let i = q + 1; i < size; i++) {
        const g = D[p][i], h = D[q][i];
        D[p][i] = g - s * (h + g * tau);
        D[q][i] = h + s * (g - h * tau);
      }
      for (let i = 0; i < size; i++) {
        const g = V[i][p], h = V[i][q];
        V[i][p] = g - s * (h + g * tau);
        V[i][q] = h + s * (g - h * tau);
      }
    }

    const eigenvalues = D.map((r, i) => r[i]);
    return { eigenvalues, eigenvectors: V };
  }

  const { eigenvalues, eigenvectors } = jacobi(cov);
  const eigenPairs = eigenvalues.map((val, idx) => ({
    val,
    vec: eigenvectors.map(row => row[idx])
  })).sort((a, b) => b.val - a.val);

  const pc1 = eigenPairs[0].vec;
  const pc2 = eigenPairs[1].vec;

  return centered.map(vec => {
    const x = vec.reduce((sum, val, j) => sum + val * pc1[j], 0);
    const y = vec.reduce((sum, val, j) => sum + val * pc2[j], 0);
    return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
  });
}



/**
 * Aggregates group statistics (e.g. Meccan vs Medinan)
 */
function computeGroupStats(group, label) {
  const count = group.length;
  if (count === 0) {
    return {
      label,
      surahsCount: 0,
      totalVerses: 0,
      totalWords: 0,
      totalChars: 0,
      avgAyahLengthWords: 0,
      avgAyahLengthChars: 0,
      avgVocabDiversity: 0,
      avgWordLength: 0,
      avgVersesPerSurah: 0,
      letterPercentages: {},
      topRhymes: []
    };
  }

  const totalVerses = group.reduce((sum, s) => sum + s.totalAyahs, 0);
  const totalWords = group.reduce((sum, s) => sum + s.totalWords, 0);
  const totalChars = group.reduce((sum, s) => sum + s.totalChars, 0);

  const avgAyahLengthWords = Number((group.reduce((sum, s) => sum + s.avgAyahLengthWords, 0) / count).toFixed(2));
  const avgAyahLengthChars = Number((group.reduce((sum, s) => sum + s.avgAyahLengthChars, 0) / count).toFixed(2));
  const avgVocabDiversity = Number((group.reduce((sum, s) => sum + s.vocabularyDiversity, 0) / count).toFixed(2));
  const avgWordLength = Number((group.reduce((sum, s) => sum + s.avgWordLength, 0) / count).toFixed(2));

  const letterAgg = {};
  ARABIC_LETTERS.forEach(l => {
    const avgP = group.reduce((sum, s) => sum + (s.letters?.plainPercentages?.[l] || 0), 0) / count;
    letterAgg[l] = Number(avgP.toFixed(2));
  });

  const rhymeCount = {};
  group.forEach(s => {
    if (s.ayahs?.verseEndings) {
      s.ayahs.verseEndings.forEach(e => {
        rhymeCount[e.pattern] = (rhymeCount[e.pattern] || 0) + e.count;
      });
    }
  });

  const topRhymes = Object.entries(rhymeCount)
    .map(([pattern, c]) => ({
      pattern,
      count: c,
      percentage: totalVerses > 0 ? Number(((c / totalVerses) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    label,
    surahsCount: count,
    totalVerses,
    totalWords,
    totalChars,
    avgAyahLengthWords,
    avgAyahLengthChars,
    avgVocabDiversity,
    avgWordLength,
    avgVersesPerSurah: Number((totalVerses / count).toFixed(1)),
    letterPercentages: letterAgg,
    topRhymes
  };
}

/**
 * Computes global letter extremes (min/max surah, zero surahs, total occurrences)
 */
function computeGlobalLetterStats(processedSurahs) {
  const globalLetterStats = {};

  ARABIC_LETTERS.forEach(letter => {
    let maxSurah = { number: 1, name: '', percentage: -1, count: 0 };
    let minSurah = { number: 1, name: '', percentage: Infinity, count: Infinity };
    let totalOccurrences = 0;
    const surahsWithZero = [];

    processedSurahs.forEach(s => {
      const p = s.letters.plainPercentages[letter] || 0;
      const c = s.letters.plainCounts[letter] || 0;
      totalOccurrences += c;

      if (p > maxSurah.percentage) {
        maxSurah = { number: s.number, name: s.name, percentage: p, count: c };
      }
      if (p < minSurah.percentage) {
        minSurah = { number: s.number, name: s.name, percentage: p, count: c };
      }
      if (c === 0) {
        surahsWithZero.push({ number: s.number, name: s.name });
      }
    });

    globalLetterStats[letter] = {
      letter,
      name: LETTER_NAMES[letter],
      maxSurah,
      minSurah,
      totalOccurrences,
      surahsWithZero,
      surahsWithZeroCount: surahsWithZero.length
    };
  });

  return globalLetterStats;
}

/**
 * Computes 114x114 similarity matrix and closest 5 surahs for each surah
 */
function computeSimilarityMatrix(surahsList, letterVectors) {
  const n = surahsList.length;
  const similarityMatrix = [];
  const closestSurahsMap = {};

  for (let i = 0; i < n; i++) {
    const row = [];
    const scores = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        row.push(1.0);
      } else {
        const sim = cosineSimilarity(letterVectors[i], letterVectors[j]);
        const simRounded = Number(sim.toFixed(4));
        row.push(simRounded);
        scores.push({
          targetSurahNumber: surahsList[j].number,
          targetSurahName: surahsList[j].name,
          similarity: Number((sim * 100).toFixed(2)),
          similarityRaw: simRounded
        });
      }
    }
    similarityMatrix.push(row);
    scores.sort((a, b) => b.similarityRaw - a.similarityRaw);
    closestSurahsMap[surahsList[i].number] = scores.slice(0, 5);
  }

  surahsList.forEach(s => {
    s.closestSurahs = closestSurahsMap[s.number] || [];
  });

  return similarityMatrix;
}

module.exports = {
  DATA_PIPELINE_VERSION,
  ARABIC_LETTERS,
  LETTER_NAMES,
  prepareAyahForLetters,
  normalizeArabicChar,
  countLetters,
  extractDiacritics,
  cleanPlainArabic,
  toSimpleMadani,
  extractAyahWords,
  extractVerseEnding,
  cosineSimilarity,
  computePCA2D,
  computeGroupStats,
  computeGlobalLetterStats,
  computeSimilarityMatrix
};
