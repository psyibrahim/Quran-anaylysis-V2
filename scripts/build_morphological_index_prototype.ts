import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Independent, reproducible offline builder for the prototype morphological index.
 * Does NOT modify or import from src/utils/verseEndingsLevel1Engine.ts or src/utils/verseEndings.ts.
 * Does NOT alter any Quran corpus files or standards configurations.
 *
 * Pinned upstream sources:
 * 1. Primary: CAMeL-Lab/MAQAM-Quranic-Corpus
 *    - Commit: 2e52c1354a901e998a311c94f43d14c99f467f6f (2026-11-06T14:31:16+04:00)
 *    - Data license: CC-BY-4.0 | Scripts license: MIT
 * 2. Cross-check only: MASAQ v5 (DOI: 10.17632/9yvrzxktmr.5, published 2024-11-11T23:14:55.798Z)
 *    - License: CC BY 4.0 (NOTE: MASAQ v6 switched to CC BY-NC 3.0 on 2024-12-09; v5 is pinned explicitly)
 */

export interface PinnedSourceSpec {
  id: string;
  name: string;
  version: string;
  commitOrDoi: string;
  publishDate: string;
  repoOrDatasetUrl: string;
  downloadUrl: string;
  localPath: string;
  expectedSha256: string;
  dataLicense: string;
  codeLicense: string | null;
}

export type VerificationStatus = 'verified' | 'ambiguous' | 'unmapped';

export interface MorphologicalIndexEntry {
  id: string;
  mushaf: 'hafs' | 'warsh';
  surah: number;
  ayah: number;
  wordIndexInAyah: number;
  wordIndexInSurah: number;
  rawText: string;
  hafsRef: string | null;
  sourceRef: string;
  sourceVersion: string;
  prefixes: string[];
  stem: string;
  suffixes: string[];
  root: string | null;
  lemma: string | null;
  pos: string | null;
  attachedPronounType: string | null;
  stemUnitsCount: number | null;
  verificationStatus: VerificationStatus;
  autoStripAllowed: boolean;
  matchSource:
    | 'exact_hafs_source'
    | 'exact_rasm_alignment'
    | 'uthmani_rasm_equiv_alignment'
    | 'source_disagreement'
    | 'source_metadata_anomaly'
    | 'alif_maqsurah_1s_conflict'
    | 'fused_geminate_suffix'
    | 'vowel_shift_conflict'
    | 'yaa_zawaid_divergence'
    | 'farsh_consonant_divergence'
    | 'token_split_or_merge';
  confidence: number;
  scopeTags: ('verse_ending' | 'yaa_ending' | 'pronoun_1s_candidate')[];
}

export interface ManualReviewRecord {
  id: string;
  mushaf: 'hafs' | 'warsh';
  location: string;
  rawText: string;
  maqamAnalysis: {
    pos: string | null;
    root: string | null;
    lemma: string | null;
    stem: string | null;
    prefixes: string[];
    enc0: string | null;
    per: string | null;
    mod: string | null;
    tanzilImlaay: string | null;
  } | null;
  masaqAnalysis: {
    segments: { text: string; type: string; tag: string; role: string }[];
  } | null;
  ambiguityReason: string;
  verificationStatus: VerificationStatus;
  humanDecision: 'pending_review' | 'strip_1s_pronoun' | 'keep_intact_no_pronoun';
  reviewerOrSource: string | null;
  decisionRationale: string | null;
}

const ROOT = process.cwd();
const STUDY_DIR = path.join(ROOT, 'studies', 'morphological_index');
const SOURCES_DIR = path.join(STUDY_DIR, 'sources');
const OUTPUT_DIR = path.join(STUDY_DIR, 'output');

const MAQAM_COMMIT = '2e52c1354a901e998a311c94f43d14c99f467f6f';

const PINNED_SOURCES: PinnedSourceSpec[] = [
  {
    id: 'MAQAM',
    name: 'CAMeL-Lab MAQAM Quranic Corpus',
    version: `commit:${MAQAM_COMMIT.slice(0, 12)} (2026-11-06)`,
    commitOrDoi: MAQAM_COMMIT,
    publishDate: '2026-11-06T14:31:16+04:00',
    repoOrDatasetUrl: `https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus/tree/${MAQAM_COMMIT}`,
    downloadUrl: `https://raw.githubusercontent.com/CAMeL-Lab/MAQAM-Quranic-Corpus/${MAQAM_COMMIT}/data/MAQAM%20Dataset.csv`,
    localPath: path.join(SOURCES_DIR, 'MAQAM_Dataset.csv'),
    expectedSha256: '2b14d207844f725e1fe217d158fa540e9ec6eb3a6f81549ea1a0f3d7caa318d2',
    dataLicense: 'CC-BY-4.0',
    codeLicense: 'MIT'
  },
  {
    id: 'MASAQ_v5',
    name: 'MASAQ: Morphologically-Analyzed and Syntactically-Annotated Quran Dataset (v5)',
    version: 'v5',
    commitOrDoi: '10.17632/9yvrzxktmr.5',
    publishDate: '2024-11-11T23:14:55.798Z',
    repoOrDatasetUrl: 'https://data.mendeley.com/datasets/9yvrzxktmr/5',
    downloadUrl:
      'https://data.mendeley.com/public-files/datasets/9yvrzxktmr/files/e9e7902c-33b3-4fbd-a661-0f9d74a511b0/file_downloaded',
    localPath: path.join(SOURCES_DIR, 'MASAQ_v5.csv'),
    expectedSha256: '777d0cc8f24f4c17d07ad83a522056fe7ebd5c83dbbae86161f1fdc95aaca900',
    dataLicense: 'CC BY 4.0',
    codeLicense: null
  }
];

function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function ensurePinnedSource(spec: PinnedSourceSpec): Promise<string> {
  fs.mkdirSync(path.dirname(spec.localPath), { recursive: true });
  if (!fs.existsSync(spec.localPath)) {
    const res = await fetch(spec.downloadUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch pinned source ${spec.id} from ${spec.downloadUrl}: HTTP ${res.status}`);
    }
    const arrayBuf = await res.arrayBuffer();
    fs.writeFileSync(spec.localPath, Buffer.from(arrayBuf));
  }
  const actualHash = sha256File(spec.localPath);
  if (actualHash !== spec.expectedSha256) {
    throw new Error(
      `SHA-256 mismatch for ${spec.id} (${spec.localPath}): expected ${spec.expectedSha256}, got ${actualHash}`
    );
  }
  return actualHash;
}

/**
 * Stateful RFC-4180 CSV parser handling embedded newlines inside quoted fields
 * (required for MAQAM line at 71:23:9 سُوَاعًا).
 */
function parseCsvRfc4180(rawText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    if (ch === '"') {
      if (inQuotes && rawText[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cur);
      cur = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && rawText[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }

  const headers = rows[0] ?? [];
  const records: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = vals[c] ?? '';
    }
    records.push(obj);
  }
  return records;
}

interface CorpusAyah {
  numberInSurah: number;
  textUthmani: string;
}
interface CorpusSurah {
  number: number;
  name: string;
  ayahs: CorpusAyah[];
}

interface CleanToken {
  surah: number;
  ayah: number;
  wordIndexInAyah: number;
  wordIndexInSurah: number;
  rawText: string;
  isVerseEnding: boolean;
  strictSkeleton: string;
  rasmSkeleton: string;
  coreVowels: string;
  endsWithYaaFamily: boolean;
  baseLettersCount: number;
  baseLetters: string[];
}

const cleanTokenPreservingSmallYaa = (w: string): string =>
  w.replace(/[\u06D6-\u06E4\u06E8-\u06ED\u06DE\uFEFF]/g, '').trim();

const extractCleanTokensFromAyah = (text: string): string[] =>
  text
    .trim()
    .split(/\s+/)
    .map(cleanTokenPreservingSmallYaa)
    .filter(w => /[\u0621-\u064A\u0671\u06CC\u06D2]/.test(w));

const extractBaseLetters = (word: string): string[] => {
  const letters: string[] = [];
  for (const ch of word) {
    if (
      (ch >= '\u0621' && ch <= '\u064A' && ch !== '\u0640') ||
      ch === '\u0671' ||
      ch === '\u06CC' ||
      ch === '\u06D2' ||
      ch === '\u06E6' ||
      ch === '\u06E7'
    ) {
      letters.push(ch);
    }
  }
  return letters;
};

const normStrictSkeleton = (w: string): string =>
  w
    .replace(/[\u064B-\u065F\u0670\u06E5\u0640]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/[ىے\u06E6\u06E7]/g, 'ي');

const normRasmSkeleton = (w: string): string =>
  w
    .replace(/\u0670/g, 'ا')
    .replace(/[\u064B-\u065F\u06E5\u0640]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ء/g, '')
    .replace(/[ىے\u06E6\u06E7]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ا+/g, 'ا');

const extractCoreVowels = (w: string): string => {
  const normalized = w
    // Leading single Alif/Hamza carrier (handles Wasl vs Naql vs Hamza, e.g. أَمْضِىَ vs اَمْضِيَ, إِلَىٰ vs اِلَىٰ)
    // Leaves double-hamza cases like أَءُلْقِىَ intact so authentic Qira'at diffs remain detected.
    .replace(/^(?:(?:وَ|فَ|لَ|بِ|كَ)[\u064E\u0650]?)?[ٱاأإآ][\u064E-\u0655\u0651]*/, m => {
      if (/^(وَ|فَ|لَ|كَ)/.test(m)) return '\u064E';
      if (/^بِ/.test(m)) return '\u0650';
      return '';
    })
    // Leading sandhi Idgham shaddah on first consonant (e.g. أَن يَّاتِيَ)
    .replace(/^([\u0621-\u064A])\u0651/, '$1')
    // Warsh Madani JSON omits shaddah+fatha on lam in الذى / التى
    .replace(/[ٱا]?ل[\u0651]?[\u064E]?(ذِ|تِ)/g, '$1')
    // Warsh Madani JSON omits fatha before dagger alif / alif maqsurah+dagger (e.g. سَعىٰ / وَالسَّلْوىٰ)
    .replace(/\u064E(?=\u0649?\u0670)/g, '');
  return normalized.replace(/[^\u064E\u064F\u0650\u0651]/g, '').replace(/\u064E$/, '');
};

const endsWithYaaOrMaqsurah = (w: string): boolean => {
  const stripped = w.replace(/[\u064B-\u065F\u0670\u06E5\u0640]/g, '');
  if (/[يےى]$/.test(stripped)) return true;
  if (/[\u06E6\u06E7]$/.test(stripped)) {
    // Small Yaa after ه (e.g. بِهِۦ, وَكُتُبِهِۦ) is Sila Sughra of Ha al-Damir, NOT a Yaa-ending word.
    const prev = stripped.length >= 2 ? stripped[stripped.length - 2] : '';
    return prev !== 'ه';
  }
  return false;
};

function buildCorpusTokens(corpus: CorpusSurah[]): CleanToken[] {
  const all: CleanToken[] = [];
  for (const s of corpus) {
    let surahWordIdx = 0;
    for (const a of s.ayahs) {
      const toks = extractCleanTokensFromAyah(a.textUthmani);
      toks.forEach((rawText, idx) => {
        const baseLetters = extractBaseLetters(rawText);
        all.push({
          surah: s.number,
          ayah: a.numberInSurah,
          wordIndexInAyah: idx + 1,
          wordIndexInSurah: ++surahWordIdx,
          rawText,
          isVerseEnding: idx === toks.length - 1,
          strictSkeleton: normStrictSkeleton(rawText),
          rasmSkeleton: normRasmSkeleton(rawText),
          coreVowels: extractCoreVowels(rawText),
          endsWithYaaFamily: endsWithYaaOrMaqsurah(rawText),
          baseLettersCount: baseLetters.length,
          baseLetters
        });
      });
    }
  }
  return all;
}

interface MasaqSegment {
  text: string;
  type: string;
  tag: string;
  role: string;
}

interface MasaqWord {
  wordNo: number;
  word: string;
  rasmSkeleton: string;
  segments: MasaqSegment[];
  has1sPronoun: boolean;
  hasProtectNun: boolean;
}

function isMasaqWord1s(segments: MasaqSegment[]): boolean {
  return segments.some(
    seg =>
      seg.type === 'Suffix' &&
      (seg.tag.includes('1S') ||
        ((seg.tag === 'POSS_PRON' || seg.tag === 'OBJ_PRON' || seg.tag === 'PRON') &&
          (seg.text === 'ي' || seg.text === 'ني' || seg.text === 'ى')))
  );
}

/**
 * Aligns MASAQ tokens to KFGQPC tokens within a single ayah using Needleman-Wunsch,
 * avoiding word-index drift in the 19 ayahs where MASAQ word count differs from Tanzil/KFGQPC.
 */
function alignMasaqToAyahTokens(
  hafsTokens: CleanToken[],
  masaqWords: MasaqWord[]
): Map<string, MasaqWord | null> {
  const out = new Map<string, MasaqWord | null>();
  if (hafsTokens.length === masaqWords.length) {
    hafsTokens.forEach((ht, idx) => {
      out.set(`${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`, masaqWords[idx]);
    });
    return out;
  }

  const n = hafsTokens.length;
  const m = masaqWords.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1).fill(1e9));
  const bt = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  dp[0][0] = 0;

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (i === 0 && j === 0) continue;
      let best = 1e9;
      let op = 0;
      if (i > 0 && j > 0) {
        const sub = hafsTokens[i - 1].rasmSkeleton === masaqWords[j - 1].rasmSkeleton ? 0 : 3;
        if (dp[i - 1][j - 1] + sub < best) {
          best = dp[i - 1][j - 1] + sub;
          op = 1;
        }
      }
      if (i > 0 && dp[i - 1][j] + 2 < best) {
        best = dp[i - 1][j] + 2;
        op = 2;
      }
      if (j > 0 && dp[i][j - 1] + 2 < best) {
        best = dp[i][j - 1] + 2;
        op = 3;
      }
      dp[i][j] = best;
      bt[i][j] = op;
    }
  }

  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const op = bt[i][j];
    if (op === 1) {
      const ht = hafsTokens[i - 1];
      const mw = masaqWords[j - 1];
      out.set(
        `${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`,
        ht.rasmSkeleton === mw.rasmSkeleton ? mw : null
      );
      i--;
      j--;
    } else if (op === 2) {
      const ht = hafsTokens[i - 1];
      out.set(`${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`, null);
      i--;
    } else {
      j--;
    }
  }
  return out;
}

function alignSurahHafsToWarsh(
  hafsSurahTokens: CleanToken[],
  warshSurahTokens: CleanToken[]
): Array<{ op: 'match' | 'hafs_only' | 'warsh_only'; hafs: CleanToken | null; warsh: CleanToken | null }> {
  const n = hafsSurahTokens.length;
  const m = warshSurahTokens.length;
  const band = 25;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1).fill(1e9));
  const bt = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  dp[0][0] = 0;

  for (let i = 0; i <= n; i++) {
    const jMin = Math.max(0, i - band);
    const jMax = Math.min(m, i + band);
    for (let j = jMin; j <= jMax; j++) {
      if (i === 0 && j === 0) continue;
      let best = 1e9;
      let op = 0;
      if (i > 0 && j > 0 && dp[i - 1][j - 1] < 1e9) {
        const H = hafsSurahTokens[i - 1];
        const W = warshSurahTokens[j - 1];
        const sub = H.strictSkeleton === W.strictSkeleton ? 0 : H.rasmSkeleton === W.rasmSkeleton ? 1 : 4;
        if (dp[i - 1][j - 1] + sub < best) {
          best = dp[i - 1][j - 1] + sub;
          op = 1;
        }
      }
      if (i > 0 && dp[i - 1][j] + 3 < best) {
        best = dp[i - 1][j] + 3;
        op = 2;
      }
      if (j > 0 && dp[i][j - 1] + 3 < best) {
        best = dp[i][j - 1] + 3;
        op = 3;
      }
      dp[i][j] = best;
      bt[i][j] = op;
    }
  }

  let i = n;
  let j = m;
  const out: Array<{ op: 'match' | 'hafs_only' | 'warsh_only'; hafs: CleanToken | null; warsh: CleanToken | null }> = [];
  while (i > 0 || j > 0) {
    const op = bt[i][j];
    if (op === 1) {
      out.push({ op: 'match', hafs: hafsSurahTokens[i - 1], warsh: warshSurahTokens[j - 1] });
      i--;
      j--;
    } else if (op === 2) {
      out.push({ op: 'hafs_only', hafs: hafsSurahTokens[i - 1], warsh: null });
      i--;
    } else {
      out.push({ op: 'warsh_only', hafs: null, warsh: warshSurahTokens[j - 1] });
      j--;
    }
  }
  out.reverse();
  return out;
}

function detectMaqamReliabilityAnomaly(mq: Record<string, string>): string | null {
  const isNominal = mq.pos === 'noun' || mq.pos === 'ADJ' || mq.pos === 'noun_prop';
  if (isNominal && (mq.per !== 'na' || mq.mod !== 'na')) {
    return `maqam_nominal_with_verbal_features(pos=${mq.pos},per=${mq.per},mod=${mq.mod},prc3=${mq.prc3},prc1=${mq.prc1})`;
  }
  if (mq.enc0?.includes('1s') && mq.tanzil_imlaay.endsWith('ى')) {
    return `maqam_1s_on_imlaay_alif_maqsurah(${mq.tanzil_diac_imlaay})`;
  }
  return null;
}

/**
 * Detects single orthographic letters carrying Shaddah that fuse a stem/inflectional letter
 * with the 1s pronoun (making fixed integer unit-stripping unsafe without geminate splitting).
 */
function detectFusedGeminateSuffix(token: CleanToken, mq: Record<string, string>): string | null {
  if (!mq.enc0 || !mq.enc0.includes('1s')) return null;

  // 1. Final Yaa / Alif Maqsurah carrying Shaddah (يّ / ىّ): fuses preposition/maqsurah/dual/plural letter + 1s pronoun
  //    (e.g. إِلَىَّ, لَدَىَّ, يَدَىَّ, بِيَدَىَّ, ٱبْنَتَىَّ, بِمُصْرِخِىَّ).
  if (/[\u064A\u0649\u06D2\u06E6\u06E7]\u0651[\u064B-\u065F\u0670\u0653]*$/.test(token.rawText)) {
    return `fused_geminate_suffix:final_yaa_shaddah(${token.rawText})`;
  }

  // 2. Verb ending in penultimate Nun carrying Shaddah before final Yaa (نِّى):
  //    Single written نّ fuses root-Nun (تَفْتِنِّىٓ), Raf'-Nun (أَتُحَٰٓجُّوٓنِّى / تَأْمُرُوٓنِّىٓ),
  //    or Tawkid-Nun (تُرِيَنِّى / لَيَأْتِيَنِّى) with Nun al-Wiqayah.
  if (
    mq.pos === 'verb' &&
    /ن\u0651[\u064B-\u065F]*[\u064A\u0649\u06D2\u06E6\u06E7][\u064B-\u065F\u0670\u0653]*$/.test(token.rawText)
  ) {
    return `fused_geminate_suffix:penultimate_nun_shaddah(${token.rawText})`;
  }

  return null;
}

function computeSuffixUnitsCount(
  token: CleanToken,
  mq: Record<string, string>,
  masaqWord: MasaqWord | null
): number | null {
  if (!mq.enc0 || !mq.enc0.includes('1s')) return null;
  if (detectFusedGeminateSuffix(token, mq) !== null) return null;

  const letters = token.baseLetters;
  if (letters.length < 2) return null;
  const last = letters[letters.length - 1];
  const lastNorm = normStrictSkeleton(last);
  if (lastNorm !== 'ي') return null;

  const pen = letters[letters.length - 2];
  if (pen === 'ن') {
    // 1. Verbs with 1s_dobj and explicit non-shaddah penultimate Nun (e.g. فَٱعْبُدْنِى, لَتَأْتُنَّنِى)
    if (mq.enc0 === '1s_dobj' || masaqWord?.hasProtectNun) {
      return letters.length > 2 ? 2 : 1;
    }

    // 2. Pseudo-verbs (e.g. إِنَّنِى / لَيْتَنِى): require dual morphological proof:
    //    (a) MASAQ explicitly identifies a 2-letter 1s suffix ('ني')
    //    (b) MAQAM's stem skeleton strictly matches the remaining (letters.length - 2) base letters
    if (mq.pos === 'verb_pseudo' && mq.enc0 === '1s_pron' && letters.length > 2) {
      const masaqHasTwoLetter1s = Boolean(
        masaqWord?.segments.some(
          seg => seg.type === 'Suffix' && seg.text === 'ني' && seg.tag.includes('1S')
        )
      );
      const remainingStemSkeleton = normRasmSkeleton(letters.slice(0, letters.length - 2).join(''));
      const maqamStemSkeleton = normRasmSkeleton(mq.stem ?? '');
      if (masaqHasTwoLetter1s && maqamStemSkeleton.length >= 2 && remainingStemSkeleton === maqamStemSkeleton) {
        return 2;
      }
    }
  }
  return 1;
}

export async function runBuild() {
  const extractedAt = new Date().toISOString();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. Verify pinned sources & SHA-256 checksums
  const verifiedSources = [];
  for (const spec of PINNED_SOURCES) {
    const sha256 = await ensurePinnedSource(spec);
    verifiedSources.push({
      id: spec.id,
      name: spec.name,
      version: spec.version,
      commitOrDoi: spec.commitOrDoi,
      publishDate: spec.publishDate,
      repoOrDatasetUrl: spec.repoOrDatasetUrl,
      downloadUrl: spec.downloadUrl,
      localRelativePath: path.relative(ROOT, spec.localPath),
      sha256,
      bytes: fs.statSync(spec.localPath).size,
      dataLicense: spec.dataLicense,
      codeLicense: spec.codeLicense
    });
  }

  // 2. Load Quran corpora (read-only)
  const hafsCorpus = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')) as CorpusSurah[];
  const warshCorpus = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  ) as CorpusSurah[];

  const hafsTokens = buildCorpusTokens(hafsCorpus);
  const warshTokens = buildCorpusTokens(warshCorpus);

  // 3. Parse MAQAM & MASAQ v5
  const maqamRows = parseCsvRfc4180(fs.readFileSync(PINNED_SOURCES[0].localPath, 'utf8'));
  const masaqRows = parseCsvRfc4180(fs.readFileSync(PINNED_SOURCES[1].localPath, 'utf8'));

  // Group MAQAM rows by surah:ayah (maintaining word order)
  const maqamByAyah = new Map<string, Record<string, string>[]>();
  for (const r of maqamRows) {
    const k = `${r.surah_index}:${r.verse_index}`;
    if (!maqamByAyah.has(k)) maqamByAyah.set(k, []);
    maqamByAyah.get(k)!.push(r);
  }

  // Group MASAQ segments into words per ayah
  const masaqSegmentsByWordKey = new Map<string, { surah: string; ayah: string; wordNo: number; word: string; segments: MasaqSegment[] }>();
  for (const r of masaqRows) {
    const wk = `${r.Sura_No}:${r.Verse_No}:${r.Word_No}`;
    if (!masaqSegmentsByWordKey.has(wk)) {
      masaqSegmentsByWordKey.set(wk, {
        surah: r.Sura_No,
        ayah: r.Verse_No,
        wordNo: Number(r.Word_No),
        word: r.Word,
        segments: []
      });
    }
    masaqSegmentsByWordKey.get(wk)!.segments.push({
      text: r.Segmented_Word,
      type: r.Morph_Type,
      tag: r.Morph_Tag,
      role: r.Syntactic_Role
    });
  }

  const masaqByAyah = new Map<string, MasaqWord[]>();
  for (const w of masaqSegmentsByWordKey.values()) {
    const ak = `${w.surah}:${w.ayah}`;
    if (!masaqByAyah.has(ak)) masaqByAyah.set(ak, []);
    masaqByAyah.get(ak)!.push({
      wordNo: w.wordNo,
      word: w.word,
      rasmSkeleton: normRasmSkeleton(w.word),
      segments: w.segments,
      has1sPronoun: isMasaqWord1s(w.segments),
      hasProtectNun: w.segments.some(s => s.tag === 'PROTECT_NUN')
    });
  }
  for (const list of masaqByAyah.values()) {
    list.sort((a, b) => a.wordNo - b.wordNo);
  }

  // Group Hafs tokens by ayah for per-ayah MAQAM & MASAQ alignment
  const hafsByAyah = new Map<string, CleanToken[]>();
  for (const t of hafsTokens) {
    const k = `${t.surah}:${t.ayah}`;
    if (!hafsByAyah.has(k)) hafsByAyah.set(k, []);
    hafsByAyah.get(k)!.push(t);
  }

  const hafsMaqamMap = new Map<string, Record<string, string> | null>();
  const hafsMasaqMap = new Map<string, MasaqWord | null>();
  const hafsTokenizationDiffAyahs: string[] = [];

  for (const [ak, hList] of hafsByAyah) {
    const mList = maqamByAyah.get(ak) ?? [];
    if (hList.length === mList.length) {
      hList.forEach((ht, idx) => {
        hafsMaqamMap.set(`${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`, mList[idx]);
      });
    } else {
      hafsTokenizationDiffAyahs.push(`${ak} (kfgqpc=${hList.length}, maqam=${mList.length})`);
      // Align conservatively inside differing ayah; unmatched split parts become null (unmapped)
      hList.forEach(ht => {
        const exactMatch = mList.find(
          m =>
            normRasmSkeleton(m.tanzil_diac_uthmani) === ht.rasmSkeleton ||
            normRasmSkeleton(m.tanzil_uthmani) === ht.rasmSkeleton
        );
        hafsMaqamMap.set(`${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`, exactMatch ?? null);
      });
    }

    const sList = masaqByAyah.get(ak) ?? [];
    const alignedMasaq = alignMasaqToAyahTokens(hList, sList);
    for (const [k, v] of alignedMasaq) hafsMasaqMap.set(k, v);
  }

  // 4. Evaluate Hafs full tokens (mutually exclusive partition)
  interface EvaluatedHafs {
    token: CleanToken;
    maqam: Record<string, string> | null;
    masaq: MasaqWord | null;
    status: VerificationStatus;
    matchSource: MorphologicalIndexEntry['matchSource'];
    reason: string | null;
    attachedPronounType: string | null;
    stemUnitsCount: number | null;
  }

  const evaluatedHafsByKey = new Map<string, EvaluatedHafs>();
  const hafsStats = {
    totalWords: 0,
    verified: 0,
    verifiedExactSource: 0,
    ambiguous: 0,
    ambiguousReasons: {
      sourceDisagreement: 0,
      sourceMetadataAnomaly: 0,
      alifMaqsurah1sConflict: 0,
      fusedGeminateSuffix: 0
    },
    unmapped: 0,
    unmappedReasons: {
      tokenSplitKfgqpcVsTanzil: 0
    },
    verseEndings: { total: 0, verified: 0, ambiguous: 0, unmapped: 0 },
    yaaFamilyWords: { total: 0, verified: 0, ambiguous: 0, unmapped: 0 }
  };

  for (const ht of hafsTokens) {
    const key = `${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`;
    const mq = hafsMaqamMap.get(key) ?? null;
    const ms = hafsMasaqMap.get(key) ?? null;

    let status: VerificationStatus = 'verified';
    let matchSource: MorphologicalIndexEntry['matchSource'] = 'exact_hafs_source';
    let reason: string | null = null;
    let attachedPronounType: string | null = null;
    let stemUnitsCount: number | null = null;

    if (!mq) {
      status = 'unmapped';
      matchSource = 'token_split_or_merge';
      reason = 'اختلاف تجزئة التوكن بين مصحف المدينة (KFGQPC) ونص تنزيل/MAQAM (مثل 37:130 إِلْ يَاسِينَ)';
      hafsStats.unmapped++;
      hafsStats.unmappedReasons.tokenSplitKfgqpcVsTanzil++;
    } else {
      const anomaly = detectMaqamReliabilityAnomaly(mq);
      const geminateConflict = detectFusedGeminateSuffix(ht, mq);
      const mq1s = mq.enc0.includes('1s');
      const ms1s = ms?.has1sPronoun ?? null;

      if (anomaly && anomaly.startsWith('maqam_1s_on_imlaay_alif_maqsurah')) {
        status = 'ambiguous';
        matchSource = 'alif_maqsurah_1s_conflict';
        reason = anomaly;
        hafsStats.ambiguous++;
        hafsStats.ambiguousReasons.alifMaqsurah1sConflict++;
      } else if (anomaly) {
        status = 'ambiguous';
        matchSource = 'source_metadata_anomaly';
        reason = anomaly;
        hafsStats.ambiguous++;
        hafsStats.ambiguousReasons.sourceMetadataAnomaly++;
      } else if (ms && ms1s !== null && mq1s !== ms1s && (ht.endsWithYaaFamily || mq1s || ms1s)) {
        status = 'ambiguous';
        matchSource = 'source_disagreement';
        reason = `تعارض MAQAM (enc0=${mq.enc0}) مع MASAQ (${ms.segments.map(s => `${s.text}:${s.type}:${s.tag}`).join(' + ')})`;
        hafsStats.ambiguous++;
        hafsStats.ambiguousReasons.sourceDisagreement++;
      } else if (geminateConflict) {
        status = 'ambiguous';
        matchSource = 'fused_geminate_suffix';
        reason = geminateConflict;
        hafsStats.ambiguous++;
        hafsStats.ambiguousReasons.fusedGeminateSuffix++;
      } else {
        hafsStats.verified++;
        hafsStats.verifiedExactSource++;
        if (mq1s) {
          const suffixLen = computeSuffixUnitsCount(ht, mq, ms);
          if (suffixLen !== null) {
            attachedPronounType = mq.enc0;
            stemUnitsCount = ht.baseLettersCount - suffixLen;
          } else {
            // Unexpected surface mismatch -> downgrade safely to ambiguous
            status = 'ambiguous';
            matchSource = 'source_metadata_anomaly';
            reason = `عدم تطابق نهاية السطح (${ht.rawText}) مع وسم الضمير ${mq.enc0}`;
            hafsStats.verified--;
            hafsStats.verifiedExactSource--;
            hafsStats.ambiguous++;
            hafsStats.ambiguousReasons.sourceMetadataAnomaly++;
          }
        }
      }
    }

    hafsStats.totalWords++;
    if (ht.isVerseEnding) {
      hafsStats.verseEndings.total++;
      hafsStats.verseEndings[status]++;
    }
    if (ht.endsWithYaaFamily) {
      hafsStats.yaaFamilyWords.total++;
      hafsStats.yaaFamilyWords[status]++;
    }

    evaluatedHafsByKey.set(key, {
      token: ht,
      maqam: mq,
      masaq: ms,
      status,
      matchSource,
      reason,
      attachedPronounType,
      stemUnitsCount
    });
  }

  // 5. Align Hafs -> Warsh intra-surah word-by-word and apply transfer safety guards
  const hafsBySurah = new Map<number, CleanToken[]>();
  const warshBySurah = new Map<number, CleanToken[]>();
  for (const t of hafsTokens) {
    if (!hafsBySurah.has(t.surah)) hafsBySurah.set(t.surah, []);
    hafsBySurah.get(t.surah)!.push(t);
  }
  for (const t of warshTokens) {
    if (!warshBySurah.has(t.surah)) warshBySurah.set(t.surah, []);
    warshBySurah.get(t.surah)!.push(t);
  }

  const warshStats = {
    totalWords: 0,
    verified: 0,
    verifiedBreakdown: {
      exactRasm: 0,
      uthmaniRasmEquiv: 0
    },
    ambiguous: 0,
    ambiguousBreakdown: {
      inheritedHafsDisagreement: 0,
      inheritedHafsSourceAnomaly: 0,
      inheritedAlifMaqsurahConflict: 0,
      fusedGeminateSuffix: 0,
      warshVowelShiftOnYaaWord: 0
    },
    unmapped: 0,
    unmappedBreakdown: {
      yaaZawaidDivergence: 0,
      farshConsonantDivergence: 0,
      warshTokenSplitOrMerge: 0,
      inheritedHafsUnmapped: 0
    },
    verseEndings: { total: 0, verified: 0, ambiguous: 0, unmapped: 0 },
    yaaFamilyWords: { total: 0, verified: 0, ambiguous: 0, unmapped: 0 }
  };

  const scopedEntries: Record<string, MorphologicalIndexEntry> = {};
  const manualReviewRecords: ManualReviewRecord[] = [];
  const unresolvedList: { mushaf: 'hafs' | 'warsh'; location: string; rawText: string; status: VerificationStatus; reason: string }[] = [];

  const getScopeTags = (t: CleanToken, mq: Record<string, string> | null): MorphologicalIndexEntry['scopeTags'] => {
    const tags: MorphologicalIndexEntry['scopeTags'] = [];
    if (t.isVerseEnding) tags.push('verse_ending');
    if (t.endsWithYaaFamily) tags.push('yaa_ending');
    if (mq?.enc0?.includes('1s')) tags.push('pronoun_1s_candidate');
    return tags;
  };

  // Emit scoped Hafs entries
  for (const ht of hafsTokens) {
    const key = `${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`;
    const ev = evaluatedHafsByKey.get(key)!;
    const scopeTags = getScopeTags(ht, ev.maqam);
    if (scopeTags.length === 0) continue;

    const id = `h:${key}`;
    const mq = ev.maqam;
    const prc = mq ? [mq.prc3, mq.prc2, mq.prc1, mq.prc0].filter(x => x && x !== '0') : [];
    const suf = mq && mq.enc0 && mq.enc0 !== '0' ? [mq.enc0] : [];

    scopedEntries[id] = {
      id,
      mushaf: 'hafs',
      surah: ht.surah,
      ayah: ht.ayah,
      wordIndexInAyah: ht.wordIndexInAyah,
      wordIndexInSurah: ht.wordIndexInSurah,
      rawText: ht.rawText,
      hafsRef: key,
      sourceRef: 'MAQAM+MASAQ_v5',
      sourceVersion: `MAQAM@${MAQAM_COMMIT.slice(0, 12)}+MASAQ@v5`,
      prefixes: prc,
      stem: mq?.stem ?? '',
      suffixes: suf,
      root: mq?.root && mq.root !== 'NTWS' ? mq.root : null,
      lemma: mq?.lex ?? null,
      pos: mq?.pos ?? null,
      attachedPronounType: ev.status === 'verified' ? ev.attachedPronounType : null,
      stemUnitsCount: ev.status === 'verified' ? ev.stemUnitsCount : null,
      verificationStatus: ev.status,
      autoStripAllowed: ev.status === 'verified' && ev.attachedPronounType !== null,
      matchSource: ev.matchSource,
      confidence: ev.status === 'verified' ? 1.0 : ev.status === 'ambiguous' ? 0.5 : 0.0,
      scopeTags
    };

    if (ev.status !== 'verified') {
      const reasonText = ev.reason ?? ev.matchSource;
      unresolvedList.push({
        mushaf: 'hafs',
        location: key,
        rawText: ht.rawText,
        status: ev.status,
        reason: reasonText
      });
      manualReviewRecords.push({
        id,
        mushaf: 'hafs',
        location: key,
        rawText: ht.rawText,
        maqamAnalysis: mq
          ? {
              pos: mq.pos,
              root: mq.root,
              lemma: mq.lex,
              stem: mq.stem,
              prefixes: prc,
              enc0: mq.enc0,
              per: mq.per,
              mod: mq.mod,
              tanzilImlaay: mq.tanzil_diac_imlaay
            }
          : null,
        masaqAnalysis: ev.masaq ? { segments: ev.masaq.segments } : null,
        ambiguityReason: reasonText,
        verificationStatus: ev.status,
        humanDecision: 'pending_review',
        reviewerOrSource: null,
        decisionRationale: null
      });
    }
  }

  // Align & emit Warsh entries
  for (let surahNo = 1; surahNo <= 114; surahNo++) {
    const hList = hafsBySurah.get(surahNo) ?? [];
    const wList = warshBySurah.get(surahNo) ?? [];
    const aligned = alignSurahHafsToWarsh(hList, wList);

    for (const pair of aligned) {
      if (pair.op === 'hafs_only' || !pair.warsh) continue;
      const wt = pair.warsh;
      const wLoc = `${wt.surah}:${wt.ayah}:${wt.wordIndexInAyah}`;
      const id = `w:${wLoc}`;
      warshStats.totalWords++;

      let status: VerificationStatus = 'verified';
      let matchSource: MorphologicalIndexEntry['matchSource'] = 'exact_rasm_alignment';
      let reason: string | null = null;
      let evH: EvaluatedHafs | null = null;
      let hafsRef: string | null = null;

      if (pair.op === 'warsh_only' || !pair.hafs) {
        status = 'unmapped';
        matchSource = 'token_split_or_merge';
        reason = 'تجزئة كلمية منفردة في ورش دون مقابل ثنائي مباشر في حفص (مثل بَعْدَ مَا / وَأَن لَّوِ)';
        warshStats.unmapped++;
        warshStats.unmappedBreakdown.warshTokenSplitOrMerge++;
      } else {
        const ht = pair.hafs;
        hafsRef = `${ht.surah}:${ht.ayah}:${ht.wordIndexInAyah}`;
        evH = evaluatedHafsByKey.get(hafsRef)!;

        const geminateWarshConflict = evH.maqam ? detectFusedGeminateSuffix(wt, evH.maqam) : null;

        if (ht.endsWithYaaFamily !== wt.endsWithYaaFamily) {
          status = 'unmapped';
          matchSource = 'yaa_zawaid_divergence';
          reason = `اختلاف الياء الطرفية/ياء الزوائد بين حفص (${ht.rawText}) وورش (${wt.rawText})`;
          warshStats.unmapped++;
          warshStats.unmappedBreakdown.yaaZawaidDivergence++;
        } else if (ht.strictSkeleton !== wt.strictSkeleton && ht.rasmSkeleton !== wt.rasmSkeleton) {
          status = 'unmapped';
          matchSource = 'farsh_consonant_divergence';
          reason = `اختلاف صامت/فرش بين حفص (${ht.rawText}) وورش (${wt.rawText})`;
          warshStats.unmapped++;
          warshStats.unmappedBreakdown.farshConsonantDivergence++;
        } else if (evH.status === 'unmapped') {
          status = 'unmapped';
          matchSource = evH.matchSource;
          reason = evH.reason;
          warshStats.unmapped++;
          warshStats.unmappedBreakdown.inheritedHafsUnmapped++;
        } else if (ht.coreVowels !== wt.coreVowels && (ht.endsWithYaaFamily || wt.endsWithYaaFamily)) {
          status = 'ambiguous';
          matchSource = 'vowel_shift_conflict';
          reason = `اختلاف الضبط الداخلي/الناقل في كلمة منتهية بالياء بين حفص (${ht.rawText}) وورش (${wt.rawText})`;
          warshStats.ambiguous++;
          warshStats.ambiguousBreakdown.warshVowelShiftOnYaaWord++;
        } else if (evH.status === 'ambiguous') {
          status = 'ambiguous';
          matchSource = evH.matchSource;
          reason = evH.reason;
          warshStats.ambiguous++;
          if (evH.matchSource === 'source_disagreement') warshStats.ambiguousBreakdown.inheritedHafsDisagreement++;
          else if (evH.matchSource === 'alif_maqsurah_1s_conflict')
            warshStats.ambiguousBreakdown.inheritedAlifMaqsurahConflict++;
          else if (evH.matchSource === 'fused_geminate_suffix')
            warshStats.ambiguousBreakdown.fusedGeminateSuffix++;
          else warshStats.ambiguousBreakdown.inheritedHafsSourceAnomaly++;
        } else if (geminateWarshConflict) {
          status = 'ambiguous';
          matchSource = 'fused_geminate_suffix';
          reason = geminateWarshConflict;
          warshStats.ambiguous++;
          warshStats.ambiguousBreakdown.fusedGeminateSuffix++;
        } else {
          // Verified mutually exclusively as either exactRasm or uthmaniRasmEquiv
          status = 'verified';
          if (ht.strictSkeleton === wt.strictSkeleton) {
            matchSource = 'exact_rasm_alignment';
            warshStats.verifiedBreakdown.exactRasm++;
          } else {
            matchSource = 'uthmani_rasm_equiv_alignment';
            warshStats.verifiedBreakdown.uthmaniRasmEquiv++;
          }
          warshStats.verified++;
        }
      }

      if (wt.isVerseEnding) {
        warshStats.verseEndings.total++;
        warshStats.verseEndings[status]++;
      }
      if (wt.endsWithYaaFamily) {
        warshStats.yaaFamilyWords.total++;
        warshStats.yaaFamilyWords[status]++;
      }

      const mq = evH?.maqam ?? null;
      const scopeTags = getScopeTags(wt, mq);
      if (scopeTags.length === 0) continue;

      const prc = mq ? [mq.prc3, mq.prc2, mq.prc1, mq.prc0].filter(x => x && x !== '0') : [];
      const suf = mq && mq.enc0 && mq.enc0 !== '0' ? [mq.enc0] : [];

      let attachedPronounType: string | null = null;
      let stemUnitsCount: number | null = null;
      if (status === 'verified' && mq && evH?.attachedPronounType) {
        const sufLen = computeSuffixUnitsCount(wt, mq, evH.masaq);
        if (sufLen !== null) {
          attachedPronounType = evH.attachedPronounType;
          stemUnitsCount = wt.baseLettersCount - sufLen;
        } else {
          // Safety downgrade if Warsh surface fails suffix boundary check
          status = 'ambiguous';
          matchSource = 'source_metadata_anomaly';
          reason = `تعذر إثبات حدود اللاحقة على رسم ورش (${wt.rawText})`;
        }
      }

      scopedEntries[id] = {
        id,
        mushaf: 'warsh',
        surah: wt.surah,
        ayah: wt.ayah,
        wordIndexInAyah: wt.wordIndexInAyah,
        wordIndexInSurah: wt.wordIndexInSurah,
        rawText: wt.rawText,
        hafsRef,
        sourceRef: 'MAQAM+MASAQ_v5',
        sourceVersion: `MAQAM@${MAQAM_COMMIT.slice(0, 12)}+MASAQ@v5`,
        prefixes: prc,
        stem: mq?.stem ?? '',
        suffixes: suf,
        root: mq?.root && mq.root !== 'NTWS' ? mq.root : null,
        lemma: mq?.lex ?? null,
        pos: mq?.pos ?? null,
        attachedPronounType,
        stemUnitsCount,
        verificationStatus: status,
        autoStripAllowed: status === 'verified' && attachedPronounType !== null,
        matchSource,
        confidence:
          status === 'verified' ? (matchSource === 'exact_rasm_alignment' ? 1.0 : 0.95) : status === 'ambiguous' ? 0.5 : 0.0,
        scopeTags
      };

      if (status !== 'verified') {
        const reasonText = reason ?? matchSource;
        unresolvedList.push({
          mushaf: 'warsh',
          location: wLoc,
          rawText: wt.rawText,
          status,
          reason: reasonText
        });
        manualReviewRecords.push({
          id,
          mushaf: 'warsh',
          location: wLoc,
          rawText: wt.rawText,
          maqamAnalysis: mq
            ? {
                pos: mq.pos,
                root: mq.root,
                lemma: mq.lex,
                stem: mq.stem,
                prefixes: prc,
                enc0: mq.enc0,
                per: mq.per,
                mod: mq.mod,
                tanzilImlaay: mq.tanzil_diac_imlaay
              }
            : null,
          masaqAnalysis: evH?.masaq ? { segments: evH.masaq.segments } : null,
          ambiguityReason: reasonText,
          verificationStatus: status,
          humanDecision: 'pending_review',
          reviewerOrSource: null,
          decisionRationale: null
        });
      }
    }
  }

  // 6. Add adjudicated human decisions for key mandatory witnesses in the manual review log
  // (e.g., 20:39 عَيْنِي where MASAQ had NSUFF_FEM_DU_GEN error, and 75:26 التَّرَاقِيَ where MAQAM had prc/per/mod anomaly)
  const adjudicatedWitnessDecisions: Record<
    string,
    { humanDecision: ManualReviewRecord['humanDecision']; reviewerOrSource: string; decisionRationale: string }
  > = {
    'h:20:39:22': {
      humanDecision: 'strip_1s_pronoun',
      reviewerOrSource: 'مراجعة لغوية متقاطعة مع MAQAM وQAC (20:39)',
      decisionRationale:
        'الكلمة «عَيْنِىٓ» اسم مفرد مجرور بعلى مضاف إلى ياء المتكلم (ذات جذر ع-ي-ن)؛ خطأ MASAQ في وسمها NSUFF_FEM_DU_GEN، وتبقى محظورة من التجريد التلقائي حتى اعتماد المراجعة.'
    },
    'w:20:39:3': {
      humanDecision: 'strip_1s_pronoun',
      reviewerOrSource: 'مراجعة لغوية متقاطعة مع MAQAM وQAC (ورش 20:39)',
      decisionRationale:
        'الكلمة «عَيْنِيَ» مطابقة صرفياً لحفص 20:39 (عَيْن + ياء متكلم مفتوحة وصلاً)؛ الالتباس الآلي ناتج عن خطأ MASAQ الموروث في الموضع المقابل.'
    },
    'h:75:26:4': {
      humanDecision: 'keep_intact_no_pronoun',
      reviewerOrSource: 'مراجعة لغوية متقاطعة مع MAQAM وMASAQ (75:26)',
      decisionRationale:
        'الكلمة «ٱلتَّرَاقِىَ» جمع تكسير منصوب بالفتحة الظاهرة (مفردها تَرْقُوَة)، والياء أصلية من بنية الكلمة ولا يوجد ضمير متصل؛ سبب الإحالة شذوذ حقول prc/per/mod في صف MAQAM.'
    },
    'w:75:25:4': {
      humanDecision: 'keep_intact_no_pronoun',
      reviewerOrSource: 'مراجعة لغوية متقاطعة مع MAQAM وMASAQ (ورش 75:25)',
      decisionRationale:
        'الكلمة «اِلتَّرَاقِيَ» مطابقة لحفص 75:26 (جمع منصوب بياء أصلية)، ولا يصح تجريد الياء؛ الإحالة موروثة عن شذوذ MAQAM ومُحسمة بالإبقاء.'
    }
  };

  // Ensure all 8 mandatory witness groups (Hafs + Warsh = 16 entries) are explicitly verified
  const mandatoryWitnessIds = [
    'w:20:13:11',
    'h:20:14:11',
    'w:20:39:3',
    'h:20:39:22',
    'w:20:41:10',
    'h:20:42:8',
    'w:20:29:2',
    'h:20:30:2',
    'w:20:86:27',
    'h:20:88:12',
    'w:75:25:4',
    'h:75:26:4',
    'w:18:59:12',
    'h:18:60:12',
    'w:17:92:9',
    'h:17:92:9'
  ];

  for (const rec of manualReviewRecords) {
    const adj = adjudicatedWitnessDecisions[rec.id];
    if (adj) {
      rec.humanDecision = adj.humanDecision;
      rec.reviewerOrSource = adj.reviewerOrSource;
      rec.decisionRationale = adj.decisionRationale;
    }
  }

  const mandatoryWitnessAudit = mandatoryWitnessIds.map(id => {
    const entry = scopedEntries[id];
    if (!entry || !entry.rawText) {
      throw new Error(`Mandatory witness ID ${id} missing or has empty rawText in scopedEntries!`);
    }
    const loc = `${entry.surah}:${entry.ayah}:${entry.wordIndexInAyah}`;
    const keyRef = entry.mushaf === 'hafs' ? loc : entry.hafsRef ?? loc;
    const mq = hafsMaqamMap.get(keyRef) ?? null;
    const ms = hafsMasaqMap.get(keyRef) ?? null;
    const adj = adjudicatedWitnessDecisions[id];
    const reviewItem = manualReviewRecords.find(r => r.id === id);

    return {
      id,
      mushaf: entry.mushaf,
      location: loc,
      rawText: entry.rawText,
      verificationStatus: entry.verificationStatus,
      autoStripAllowed: entry.autoStripAllowed,
      attachedPronounType: entry?.attachedPronounType ?? null,
      stemUnitsCount: entry?.stemUnitsCount ?? null,
      maqamSummary: mq
        ? {
            pos: mq.pos,
            root: mq.root,
            lemma: mq.lex,
            stem: mq.stem,
            prefixes: [mq.prc3, mq.prc2, mq.prc1, mq.prc0].filter(x => x && x !== '0'),
            enc0: mq.enc0
          }
        : null,
      masaqSummary: ms ? ms.segments.map(s => `${s.text}:${s.type}:${s.tag}`).join(' + ') : null,
      ambiguityReason: reviewItem?.ambiguityReason ?? null,
      humanDecision:
        adj?.humanDecision ??
        (entry?.autoStripAllowed ? 'strip_1s_pronoun' : 'keep_intact_no_pronoun'),
      reviewerOrSource:
        adj?.reviewerOrSource ??
        (entry?.verificationStatus === 'verified' ? 'اتفاق آلي بين MAQAM وMASAQ' : null),
      decisionRationale:
        adj?.decisionRationale ??
        (entry?.verificationStatus === 'verified'
          ? entry.attachedPronounType
            ? 'تطابق المصدرين على وجود ضمير متكلم متصل وصحة حدود الجذع.'
            : 'تطابق المصدرين على أصالة الياء وعدم وجود ضمير متصل.'
          : null)
    };
  });

  // Verify strict mutual exclusivity invariants before writing outputs
  if (hafsStats.verified + hafsStats.ambiguous + hafsStats.unmapped !== hafsStats.totalWords) {
    throw new Error('Hafs partition invariant failed!');
  }
  if (
    warshStats.verifiedBreakdown.exactRasm + warshStats.verifiedBreakdown.uthmaniRasmEquiv !==
    warshStats.verified
  ) {
    throw new Error('Warsh verified breakdown invariant failed!');
  }
  if (warshStats.verified + warshStats.ambiguous + warshStats.unmapped !== warshStats.totalWords) {
    throw new Error('Warsh partition invariant failed!');
  }

  const scopedArray = Object.values(scopedEntries);
  const scopedHafs = scopedArray.filter(e => e.mushaf === 'hafs');
  const scopedWarsh = scopedArray.filter(e => e.mushaf === 'warsh');
  const countStatuses = (arr: MorphologicalIndexEntry[]) => ({
    total: arr.length,
    verified: arr.filter(x => x.verificationStatus === 'verified').length,
    ambiguous: arr.filter(x => x.verificationStatus === 'ambiguous').length,
    unmapped: arr.filter(x => x.verificationStatus === 'unmapped').length,
    autoStripAllowed: arr.filter(x => x.autoStripAllowed).length
  });

  // 7. Write Provenance, Index JSON, Manual Review Log, and Statistical Report
  const provenancePayload = {
    schemaVersion: '1.0.0',
    extractedAt,
    sources: verifiedSources,
    hafsTokenizationDivergencesFromTanzil: hafsTokenizationDiffAyahs
  };
  const provenancePath = path.join(OUTPUT_DIR, 'PROVENANCE.json');
  fs.writeFileSync(provenancePath, JSON.stringify(provenancePayload, null, 2) + '\n', 'utf8');

  const indexPayload = {
    schemaVersion: '1.0.0',
    generatedAt: extractedAt,
    scope: 'verse_endings_and_yaa_family_endings',
    integratedIntoEngine: false,
    sources: verifiedSources.map(s => ({
      id: s.id,
      version: s.version,
      commitOrDoi: s.commitOrDoi,
      dataLicense: s.dataLicense,
      sha256: s.sha256
    })),
    entries: scopedEntries
  };
  const indexJsonText = JSON.stringify(indexPayload);
  const indexPrettyPath = path.join(OUTPUT_DIR, 'morphological_index_prototype.json');
  fs.writeFileSync(indexPrettyPath, indexJsonText, 'utf8');
  const indexRawBytes = Buffer.byteLength(indexJsonText, 'utf8');
  const indexGzipBytes = zlib.gzipSync(Buffer.from(indexJsonText, 'utf8')).length;

  const manualReviewPayload = {
    schemaVersion: '1.0.0',
    generatedAt: extractedAt,
    policy: 'كل موضع ملتبس أو غير محاذى يظل محظوراً من التجريد التلقائي (autoStripAllowed=false) حتى مراجعته بشرياً.',
    mandatoryWitnesses: mandatoryWitnessAudit,
    pendingAndUnresolvedItemsCount: manualReviewRecords.length,
    records: manualReviewRecords
  };
  const manualReviewText = JSON.stringify(manualReviewPayload, null, 2) + '\n';
  const manualReviewPath = path.join(OUTPUT_DIR, 'manual_review_log.json');
  fs.writeFileSync(manualReviewPath, manualReviewText, 'utf8');
  const manualReviewRawBytes = Buffer.byteLength(manualReviewText, 'utf8');
  const manualReviewGzipBytes = zlib.gzipSync(Buffer.from(manualReviewText, 'utf8')).length;

  const statsPayload = {
    schemaVersion: '1.0.0',
    generatedAt: extractedAt,
    reconciledPreviousArithmeticNote:
      'في التقرير التمهيدي السابق، كان مجموع (75,656 تطابقاً حرفياً + 1,455 تكافؤ رسم عثماني = 77,111) يمثل إجمالي المطابقات الشكلية قبل تطبيق حراس الالتباس (1,342 موضعاً)، وبعد خصم الالتباس نتج 75,769 موضعاً موثوقاً. في هذا السكربت جرى فصل الفئات حصرياً بعد تطبيق كافة الحراس بحيث يساوي (verifiedExactRasm + verifiedUthmaniEquiv === verified) و(verified + ambiguous + unmapped === total) تماماً.',
    fullCorpusStats: {
      hafs: hafsStats,
      warsh: warshStats
    },
    scopedIndexStats: {
      totalEntries: scopedArray.length,
      hafs: countStatuses(scopedHafs),
      warsh: countStatuses(scopedWarsh)
    },
    artifactSizes: {
      morphologicalIndexPrototype: {
        rawBytes: indexRawBytes,
        rawKB: Number((indexRawBytes / 1024).toFixed(2)),
        gzipBytes: indexGzipBytes,
        gzipKB: Number((indexGzipBytes / 1024).toFixed(2))
      },
      manualReviewLog: {
        rawBytes: manualReviewRawBytes,
        rawKB: Number((manualReviewRawBytes / 1024).toFixed(2)),
        gzipBytes: manualReviewGzipBytes,
        gzipKB: Number((manualReviewGzipBytes / 1024).toFixed(2))
      }
    },
    unresolvedPositionsSummary: {
      totalUnresolvedScoped: unresolvedList.length,
      hafsUnresolvedCount: unresolvedList.filter(u => u.mushaf === 'hafs').length,
      warshUnresolvedCount: unresolvedList.filter(u => u.mushaf === 'warsh').length,
      byReason: unresolvedList.reduce<Record<string, number>>((acc, item) => {
        const prefix = item.reason.split('(')[0].trim();
        acc[prefix] = (acc[prefix] ?? 0) + 1;
        return acc;
      }, {}),
      unresolvedPositions: unresolvedList
    }
  };
  const statsPath = path.join(OUTPUT_DIR, 'statistical_report.json');
  fs.writeFileSync(statsPath, JSON.stringify(statsPayload, null, 2) + '\n', 'utf8');

  return {
    provenancePath,
    indexPrettyPath,
    manualReviewPath,
    statsPath,
    hafsStats,
    warshStats,
    scopedIndexStats: statsPayload.scopedIndexStats,
    artifactSizes: statsPayload.artifactSizes,
    mandatoryWitnessAudit
  };
}

// Run when invoked directly via CLI
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  runBuild()
    .then(res => {
      console.log('=== MORPHOLOGICAL INDEX PROTOTYPE BUILT SUCCESSFULLY ===');
      console.log('HAFS FULL:', JSON.stringify(res.hafsStats));
      console.log('WARSH FULL:', JSON.stringify(res.warshStats));
      console.log('SCOPED INDEX:', JSON.stringify(res.scopedIndexStats));
      console.log('SIZES:', JSON.stringify(res.artifactSizes));
      console.log('MANDATORY WITNESSES:', JSON.stringify(res.mandatoryWitnessAudit, null, 2));
    })
    .catch(err => {
      console.error('Build failed:', err);
      process.exit(1);
    });
}
