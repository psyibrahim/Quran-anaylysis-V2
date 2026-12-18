import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import wawoff2 from 'wawoff2';
import {
  transformQuranTextForDisplay,
} from '../src/utils/dotlessDisplay';

const FONTS_DIR = path.resolve(process.cwd(), 'public/fonts');
const WOFF2_PATH = path.join(FONTS_DIR, 'DotlessQuranNaskh-Regular.woff2');
const TTF_PATH = path.join(FONTS_DIR, 'DotlessQuranNaskh-Regular.ttf');
const OFL_PATH = path.join(FONTS_DIR, 'OFL.txt');
const NOTES_PATH = path.join(FONTS_DIR, 'MODIFICATION_NOTES.txt');

const EXPECTED_WOFF2_SHA256 = '9badd0bab6953ccca8ad8c7b1059f493be70b9102ef8dbcc119ee54c23c87d79';
const EXPECTED_TTF_SHA256 = '60db6e6cf9f7ab7048518559301d2583646eb73cd810ff45dc127ec4d3052960';

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

test('1. ملفات الخط المخصص والترخيص موجودة في public/fonts وتطابق بصمات SHA-256 المعتمدة مع بقاء الخطوط الأصلية', () => {
  for (const p of [
    WOFF2_PATH,
    TTF_PATH,
    OFL_PATH,
    NOTES_PATH,
    path.join(FONTS_DIR, 'KFGQPC-Uthmanic-Hafs.woff2'),
    path.join(FONTS_DIR, 'KFGQPC-Warsh.woff2'),
  ]) {
    assert.ok(fs.existsSync(p), `Missing required asset: ${p}`);
  }

  assert.equal(sha256File(WOFF2_PATH), EXPECTED_WOFF2_SHA256, 'WOFF2 SHA-256 mismatch');
  assert.equal(sha256File(TTF_PATH), EXPECTED_TTF_SHA256, 'TTF SHA-256 mismatch');

  const ofl = fs.readFileSync(OFL_PATH, 'utf8');
  assert.ok(ofl.includes('SIL OPEN FONT LICENSE Version 1.1'));
  assert.ok(ofl.includes('Copyright (c) 1994-2026, SIL Global'));
  assert.ok(ofl.includes('with Reserved Font Names "Scheherazade" and "SIL"'));

  const notes = fs.readFileSync(NOTES_PATH, 'utf8');
  assert.ok(notes.includes(EXPECTED_WOFF2_SHA256));
  assert.ok(notes.includes(EXPECTED_TTF_SHA256));
  assert.ok(notes.includes('Dotless Quran Naskh'));
});

test('2. تعريف @font-face وسلسلة fallback الآمنة دون استبدال Scheherazade New أو الخطوط الأصلية', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

  // بقاء Scheherazade New وخطوط حفص وورش الأصلية دون تعديل
  assert.ok(html.includes('family=Scheherazade+New'));
  assert.ok(css.includes("--font-quran-hafs: 'KFGQPC Uthmanic Hafs'"));
  assert.ok(css.includes("--font-quran-warsh: 'KFGQPC Warsh'"));

  const dotlessOnlyMatch = css.match(/\.font-quran-dotless\s*\{([^}]+)\}/);
  assert.ok(dotlessOnlyMatch, '.font-quran-dotless rule must remain intact');
  assert.ok(
    dotlessOnlyMatch[1].includes("'Scheherazade New', 'Amiri Quran', 'Amiri', serif"),
    '.font-quran-dotless stack must remain unchanged for dotless-only mode'
  );

  // تعريف @font-face مستقل للخط المخصص
  const ffMatch = css.match(/@font-face\s*\{[^}]*font-family:\s*'Dotless Quran Naskh'[^}]*\}/);
  assert.ok(ffMatch, '@font-face for Dotless Quran Naskh must be defined');
  assert.ok(ffMatch[0].includes("url('/fonts/DotlessQuranNaskh-Regular.woff2') format('woff2')"));
  assert.ok(ffMatch[0].includes("url('/fonts/DotlessQuranNaskh-Regular.ttf') format('truetype')"));

  // سلسلة fallback في .font-quran-dotless-plain تستبعد أي خط يعيد توليد شدة لفظ الجلالة
  const plainMatch = css.match(/\.font-quran-dotless-plain\s*\{([^}]+)\}/);
  assert.ok(plainMatch, '.font-quran-dotless-plain rule must be defined');
  const plainStack = plainMatch[1];
  assert.ok(plainStack.includes("'Dotless Quran Naskh'"), 'Must prioritize Dotless Quran Naskh');
  assert.ok(plainStack.indexOf("'Dotless Quran Naskh'") < plainStack.indexOf("'IBM Plex Sans Arabic'"));
  assert.ok(plainStack.includes("'IBM Plex Sans Arabic'"));
  assert.ok(plainStack.includes("'Noto Sans Arabic'"));

  for (const unsafeFont of [
    'Scheherazade New',
    'Amiri Quran',
    'Amiri',
    'KFGQPC Uthmanic Hafs',
    'KFGQPC Warsh',
  ]) {
    assert.ok(
      !plainStack.includes(unsafeFont),
      `Unsafe fallback font "${unsafeFont}" must NOT appear in .font-quran-dotless-plain`
    );
  }
  assert.ok(
    !/,\s*serif\s*;/.test(plainStack),
    'Generic serif fallback must NOT appear in .font-quran-dotless-plain'
  );
});

test('3. اختيار الصنف الصحيح في QuranReader.tsx لجميع تركيبات (بدون نقط × بدون تشكيل)', () => {
  const reader = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuranReader.tsx'), 'utf8');

  assert.ok(reader.includes('const isDotlessDisplayActive = effectiveDisplayOptions.removeDots;'));
  assert.ok(
    reader.includes('const isDotlessPlainDisplayActive =\n    effectiveDisplayOptions.removeDots && effectiveDisplayOptions.stripTashkeel;') ||
    reader.includes('const isDotlessPlainDisplayActive = effectiveDisplayOptions.removeDots && effectiveDisplayOptions.stripTashkeel;')
  );
  assert.ok(reader.includes("? 'font-quran-dotless-plain'"));
  assert.ok(reader.includes("? 'font-quran-dotless'"));
  assert.equal((reader.match(/\$\{quranFontModeClass\}/g) || []).length, 6);

  // محاكاة نفس تعبير الاختيار لجميع الحالات الأربع
  const resolveClass = (removeDots: boolean, stripTashkeel: boolean) => {
    const isDotless = removeDots;
    const isDotlessPlain = removeDots && stripTashkeel;
    return isDotlessPlain ? 'font-quran-dotless-plain' : isDotless ? 'font-quran-dotless' : '';
  };

  assert.equal(resolveClass(false, false), '');
  assert.equal(resolveClass(false, true), '');
  assert.equal(resolveClass(true, false), 'font-quran-dotless');
  assert.equal(resolveClass(true, true), 'font-quran-dotless-plain');
});

test('4. عدم تغيير النص المعروض أو خرائط UTF-16 في dotlessDisplay.ts مع خلو حالة الدمج من الشدة وZWJ', () => {
  const samples: Array<{ raw: string; targetWord: string; expectedMapped: string }> = [
    { raw: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', targetWord: 'ٱللَّهِ', expectedMapped: 'ٱلله' },
    { raw: 'وَٱللَّهُ عَلِيمٌ حَكِيمٌ', targetWord: 'وَٱللَّهُ', expectedMapped: 'وٱلله' },
    { raw: 'وَلِلَّهِ مُلْكُ ٱلسَّمَٰوَٰتِ', targetWord: 'وَلِلَّهِ', expectedMapped: 'ولله' },
    { raw: 'لِءَادَمَ ٱسْجُدُوا۟', targetWord: 'لِءَادَمَ', expectedMapped: 'لءادم' },
  ];

  for (const { raw, targetWord, expectedMapped } of samples) {
    // النص الخام وخريطة الإزاحة دون تغيير عند تعطيل الخيارين
    const unchanged = transformQuranTextForDisplay(raw, {
      removeDots: false,
      noonMode: 'dotted',
      stripTashkeel: false,
    });
    assert.equal(unchanged.text, raw);
    const rawStart = raw.indexOf(targetWord);
    const rawEnd = rawStart + targetWord.length;
    assert.ok(rawStart >= 0, `Target word not found: ${targetWord}`);
    assert.deepEqual(unchanged.mapSpan({ rawStart, rawEnd }), { rawStart, rawEnd });

    // حالة الاجتماع: خلو من الشدة U+0651 ومن ZWJ U+200D ودقة mapSpan
    const combined = transformQuranTextForDisplay(raw, {
      removeDots: true,
      noonMode: 'dotless',
      stripTashkeel: true,
    });
    assert.ok(!combined.text.includes('\u0651'), `Shadda leaked into "${combined.text}"`);
    assert.ok(!combined.text.includes('\u200D'), `ZWJ injected into "${combined.text}"`);
    const mapped = combined.mapSpan({ rawStart, rawEnd });
    assert.ok(mapped.rawStart >= 0 && mapped.rawEnd <= combined.text.length && mapped.rawStart < mapped.rawEnd);
    assert.equal(combined.text.slice(mapped.rawStart, mapped.rawEnd), expectedMapped);
  }
});

test('5. فحص ثنائي مباشر لملف WOFF2 المدمج: GSUB/L16 مقلّص إلى 6 subtables وصفر مراجع لـ L12 دون RFNs في الأسماء', async () => {
  const woff2 = fs.readFileSync(WOFF2_PATH);
  const ttf = Buffer.from(await wawoff2.decompress(woff2));

  const nt = ttf.readUInt16BE(4);
  const tables: Record<string, Buffer> = {};
  for (let i = 0; i < nt; i++) {
    const tag = ttf.subarray(12 + i * 16, 16 + i * 16).toString('ascii');
    const off = ttf.readUInt32BE(20 + i * 16);
    const len = ttf.readUInt32BE(24 + i * 16);
    tables[tag] = ttf.subarray(off, off + len);
  }

  const gsub = tables['GSUB'];
  assert.ok(gsub, 'GSUB table missing');
  const llOff = gsub.readUInt16BE(8);
  const lookupCount = gsub.readUInt16BE(llOff);
  assert.equal(lookupCount, 51);
  const l16Off = llOff + gsub.readUInt16BE(llOff + 2 + 16 * 2);
  const l16Type = gsub.readUInt16BE(l16Off);
  const l16Count = gsub.readUInt16BE(l16Off + 4);
  assert.equal(l16Type, 5);
  assert.equal(l16Count, 6, 'L16 must contain only the 6 explicit-shadda subtables');

  // تأكد من عدم استدعاء L12 من أي subtable في L16
  for (let si = 0; si < l16Count; si++) {
    const sp = l16Off + gsub.readUInt16BE(l16Off + 6 + si * 2);
    const fmt = gsub.readUInt16BE(sp);
    assert.equal(fmt, 3);
    const glyphCount = gsub.readUInt16BE(sp + 2);
    const substCount = gsub.readUInt16BE(sp + 4);
    for (let k = 0; k < substCount; k++) {
      const refLookup = gsub.readUInt16BE(sp + 6 + glyphCount * 2 + k * 4 + 2);
      assert.notEqual(refLookup, 12, `L16 sub[${si}] must not invoke L12`);
    }
  }

  // تأكد من اسم العائلة وعدم وجود RFNs في IDs 1..6
  const nameT = tables['name'];
  const nCount = nameT.readUInt16BE(2);
  const strOff = nameT.readUInt16BE(4);
  const names: Record<number, string> = {};
  for (let i = 0; i < nCount; i++) {
    const nid = nameT.readUInt16BE(6 + i * 12 + 6);
    const len = nameT.readUInt16BE(6 + i * 12 + 8);
    const off = nameT.readUInt16BE(6 + i * 12 + 10);
    // UTF-16BE decode cleanly:
    const raw = nameT.subarray(strOff + off, strOff + off + len);
    const be = Buffer.alloc(raw.length);
    for (let b = 0; b < raw.length; b += 2) { be[b] = raw[b + 1]; be[b + 1] = raw[b]; }
    names[nid] = be.toString('utf16le');
  }
  assert.equal(names[1], 'Dotless Quran Naskh');
  assert.equal(names[6], 'DotlessQuranNaskh-Regular');
  for (const nid of [1, 2, 3, 4, 5, 6]) {
    assert.ok(!/scheherazade|\bsil\b/i.test(names[nid] || ''), `RFN violation in nameID=${nid}: ${names[nid]}`);
  }
});
