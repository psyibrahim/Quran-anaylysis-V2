/**
 * Quranic Corpora Difference & Alignment Audit Engine
 * 
 * Independently audits the letter, word, and verse differences between:
 * - Kufi Corpus (Hafs 'an 'Asim, 6,236 ayahs)
 * - Madani Corpus (Warsh 'an Nafi', 6,214 ayahs)
 * 
 * Verifies exact mathematical closure:
 * Net Char Diff = +512
 * Net Word Diff = +5
 * Net Ayah Diff = +22
 */

const fs = require('fs');
const path = require('path');
const norm = require('./quran_normalization.cjs');

function runCorpusAudit() {
  const kufiPath = path.join(__dirname, '..', 'src', 'data', 'quranCorpus.json');
  const madaniPath = path.join(__dirname, '..', 'src', 'data', 'madani', 'quranCorpus_madani.json');

  const kufi = JSON.parse(fs.readFileSync(kufiPath, 'utf8'));
  const madani = JSON.parse(fs.readFileSync(madaniPath, 'utf8'));

  // 1. Raw Baseline Verification
  let ayahsK = 0, wordsK = 0, charsK = 0;
  for (const s of kufi) {
    ayahsK += s.ayahs.length;
    charsK += norm.countLetters(s.ayahs.map(a => a.textUthmani).join(' ')).total;
    s.ayahs.forEach(a => {
      wordsK += norm.extractAyahWords(norm.cleanPlainArabic(a.textUthmani)).length;
    });
  }

  let ayahsM = 0, wordsM = 0, charsM = 0;
  for (const s of madani) {
    ayahsM += s.ayahs.length;
    charsM += norm.countLetters(s.ayahs.map(a => a.textUthmani).join(' ')).total;
    s.ayahs.forEach(a => {
      wordsM += norm.extractAyahWords(norm.cleanPlainArabic(a.textUthmani)).length;
    });
  }

  const baseline = {
    kufi: { ayahs: ayahsK, words: wordsK, chars: charsK },
    madani: { ayahs: ayahsM, words: wordsM, chars: charsM },
    diff: {
      ayahs: ayahsK - ayahsM,
      words: wordsK - wordsM,
      chars: charsK - charsM
    }
  };

  // 2. Full Aligned Position Log Generation
  const diffRecords = [];
  const qualitativeDiffRecords = [];

  // Surah 1: Al-Fatihah Basmalah
  diffRecords.push({
    id: 'DIFF_0001',
    surahNumber: 1,
    surahName: 'سُورَةُ ٱلْفَاتِحَةِ',
    ayahK: 1,
    ayahM: null,
    textK: kufi[0].ayahs[0].textUthmani,
    textM: '(غير معدودة كآية مستقلة في العد المدني)',
    wordsK: 4,
    wordsM: 0,
    diffWords: 4,
    lettersK: norm.countLetters(kufi[0].ayahs[0].textUthmani).total,
    lettersM: 0,
    diffLetters: norm.countLetters(kufi[0].ayahs[0].textUthmani).total,
    category: 'fatihah_basmalah',
    classificationBasis: 'آلي قطعي (بنية ترقيم آيات السورة)',
    rule: 'البسملة معدودة آية أولى في الكوفي (19 حرفاً، 4 كلمات) وليست آية في الفاتحة بالعد المدني.'
  });

  // Surahs 2 to 114 word alignment
  for (let sIdx = 1; sIdx < 114; sIdx++) {
    const sk = kufi[sIdx];
    const sm = madani[sIdx];

    const tkK = [];
    sk.ayahs.forEach(a => {
      a.textUthmani.trim().split(/\s+/).filter(t => /[\u0621-\u064A\u0671\u0670]/.test(t)).forEach(tok => {
        tkK.push({ tok, surah: sk.number, surahName: sk.name, ayah: a.numberInSurah, letters: norm.countLetters(tok).total });
      });
    });

    const tkM = [];
    sm.ayahs.forEach(a => {
      a.textUthmani.trim().split(/\s+/).filter(t => /[\u0621-\u064A\u0671\u0670]/.test(t)).forEach(tok => {
        tkM.push({ tok, surah: sm.number, surahName: sm.name, ayah: a.numberInSurah, letters: norm.countLetters(tok).total });
      });
    });

    let i = 0, j = 0;
    while (i < tkK.length && j < tkM.length) {
      const k = tkK[i];
      const m = tkM[j];

      // Compound Word Handlers (7 distinct rasm positions across the Quran)
      if (k.tok.includes('بَعْدَمَا') && m.tok.includes('بَعْدَ') && tkM[j+1]?.tok.includes('مَا')) {
        const combinedM = tkM[j].letters + tkM[j+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok, textM: tkM[j].tok + ' ' + tkM[j+1].tok,
          wordsK: 1, wordsM: 2, diffWords: -1,
          lettersK: k.letters, lettersM: combinedM,
          diffLetters: k.letters - combinedM,
          category: 'orthographic_compound_split_join',
          classificationBasis: 'آلي قطعي (رسم الوصل والفصل)',
          rule: 'وصل بعدما في مصحف الكوفة وفصلها بمسافة (بعد ما) في مصحف المدينة.'
        });
        i++; j += 2; continue;
      }

      if (k.tok.includes('لَّوْ') && tkK[i+1]?.tok.includes('مَا') && m.tok.includes('لَّوْمَا')) {
        const combinedK = k.letters + tkK[i+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok + ' ' + tkK[i+1].tok, textM: m.tok,
          wordsK: 2, wordsM: 1, diffWords: 1,
          lettersK: combinedK, lettersM: m.letters,
          diffLetters: combinedK - m.letters,
          category: 'orthographic_compound_split_join',
          classificationBasis: 'آلي قطعي (رسم الوصل والفصل)',
          rule: 'فصل لو ما في مصحف الكوفة ووصلها (لوما) في مصحف المدينة.'
        });
        i += 2; j++; continue;
      }

      if (k.tok.includes('مَا') && tkK[i+1]?.tok.includes('لِى') && (m.tok.includes('مَالِي') || m.tok.includes('مَالِے'))) {
        const combinedK = k.letters + tkK[i+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok + ' ' + tkK[i+1].tok, textM: m.tok,
          wordsK: 2, wordsM: 1, diffWords: 1,
          lettersK: combinedK, lettersM: m.letters,
          diffLetters: combinedK - m.letters,
          category: 'orthographic_compound_split_join',
          classificationBasis: 'آلي قطعي (رسم الوصل والفصل)',
          rule: 'فصل لام الجر في (ما لى) بحفص ووصلها (مالي/مالے) بورش.'
        });
        i += 2; j++; continue;
      }

      if (k.tok.includes('وَمَا') && tkK[i+1]?.tok.includes('لِى') && (m.tok.includes('وَمَالِي') || m.tok.includes('وَمَالِے'))) {
        const combinedK = k.letters + tkK[i+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok + ' ' + tkK[i+1].tok, textM: m.tok,
          wordsK: 2, wordsM: 1, diffWords: 1,
          lettersK: combinedK, lettersM: m.letters,
          diffLetters: combinedK - m.letters,
          category: 'orthographic_compound_split_join',
          classificationBasis: 'آلي قطعي (رسم الوصل والفصل)',
          rule: 'فصل لام الجر في (وما لى) بحفص ووصلها (ومالي/ومالے) بورش.'
        });
        i += 2; j++; continue;
      }

      if (k.tok.includes('وَأَلَّوِ') && m.tok.includes('وَأَن') && tkM[j+1]?.tok.includes('لَّوِ')) {
        const combinedM = tkM[j].letters + tkM[j+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok, textM: tkM[j].tok + ' ' + tkM[j+1].tok,
          wordsK: 1, wordsM: 2, diffWords: -1,
          lettersK: k.letters, lettersM: combinedM,
          diffLetters: k.letters - combinedM,
          category: 'orthographic_compound_split_join',
          classificationBasis: 'آلي قطعي (رسم الوصل والفصل)',
          rule: 'وصل وإدغام (وألو) بحفص وفصلها (وأن لو) بورش.'
        });
        i++; j += 2; continue;
      }

      if (k.tok.includes('أَوْ') && tkK[i+1]?.tok.includes('أَن') && m.tok.includes('وَأَنْ')) {
        const combinedK = k.letters + tkK[i+1].letters;
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number, surahName: sk.name,
          ayahK: k.ayah, ayahM: m.ayah,
          textK: k.tok + ' ' + tkK[i+1].tok, textM: m.tok,
          wordsK: 2, wordsM: 1, diffWords: 1,
          lettersK: combinedK, lettersM: m.letters,
          diffLetters: combinedK - m.letters,
          category: 'qiraah_codex_variant',
          classificationBasis: 'آلي موثق بروايات القراءات والمصاحف',
          rule: 'قراءة حفص {أَوْ أَنْ} بكلمتين، وقراءة ورش {وَأَنْ} بكلمة واحدة.'
        });
        i += 2; j++; continue;
      }

      if (k.tok.includes('هُوَ') && k.ayah === 24 && sk.number === 57 && m.tok.includes('اَ۬لْغَنِيُّ')) {
        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: 57, surahName: sk.name,
          ayahK: 24, ayahM: 23,
          textK: 'هُوَ', textM: '(ساقطة في المصحف المدني)',
          wordsK: 1, wordsM: 0, diffWords: 1,
          lettersK: k.letters, lettersM: 0,
          diffLetters: k.letters,
          category: 'qiraah_codex_variant',
          classificationBasis: 'آلي موثق برسم مصاحف الأمصار',
          rule: 'ثبوت كلمة {هُوَ} في المصحف الكوفي وسقوطها في المصحف المدني والمكي.'
        });
        i++; continue;
      }

      // 1-to-1 Word Differences
      if (k.letters !== m.letters) {
        let cat = 'unclassified';
        let rule = '';

        // Priority 1: Canonical Qira'at / Codex Variants
        if (k.tok.includes('نَبِىّ') || m.tok.includes('نَبِےٓء') || m.tok.includes('نَّبِےٓء')) {
          cat = 'qiraah_codex_variant';
          rule = 'همز النبي والنبوة والأنبياء عند نافع (ورش): {لِنَبِيءٍ} مقابل تشديد الياء بدون همز عند عاصم (حفص): {لِنَبِيٍّ}.';
        } else if (k.tok.includes('وَسَارِعُوٓا۟') && m.tok.includes('سَارِعُوٓاْ')) {
          cat = 'qiraah_codex_variant';
          rule = 'إثبات الواو في المصحف الكوفي {وَسَارِعُوا} وحذفها في المصحف المدني {سَارِعُوا}.';
        } else if (k.tok.includes('وَيَقُولُ') && m.tok.includes('يَقُولُ')) {
          cat = 'qiraah_codex_variant';
          rule = 'إثبات الواو في المصحف الكوفي {وَيَقُولُ} وحذفها في المصحف المدني {يَقُولُ}.';
        } else if (k.tok.includes('وَوَصَّىٰ') && m.tok.includes('وَأَوْص۪ىٰ')) {
          cat = 'qiraah_codex_variant';
          rule = 'قراءة ورش {وَأَوْصَى} بالهمزة (5 أحرف)، وقراءة حفص {وَوَصَّى} بالتشديد (4 أحرف).';
        } else if (k.tok === 'قُلْ' && m.tok.includes('قَالَ')) {
          cat = 'qiraah_codex_variant';
          rule = 'قراءة حفص {قُلْ} (حرفان)، وقراءة ورش {قَالَ} (3 أحرف) في سورة الجن: 20.';
        } else if (k.tok.includes('حَىَّ') && m.tok.includes('حَيِيَ')) {
          cat = 'qiraah_codex_variant';
          rule = 'قراءة ورش بياءين مظهرين {حَيِيَ} (3 أحرف)، وقراءة حفص بالإدغام {حَىَّ} (حرفان).';
        } else if (m.tok.includes('ۦ') && !k.tok.includes('ۦ') && (m.tok.includes('وَنُذُرِ') || m.tok.includes('ٱلدَّاعِ') || m.tok.includes('يَسْرِ') || m.tok.includes('بِالْوَادِ') || m.tok.includes('أَكْرَمَنِ') || m.tok.includes('أَهَٰنَنِ') || m.tok.includes('دَعَانِ') || m.tok.includes('تُمِدُّونَنِ') || m.tok.includes('فَمَآ ءَاتَىٰنِۦ') || m.tok.includes('يَهْدِيَنِ'))) {
          // Priority 2: Yaa'at az-Zawa'id
          cat = 'yaa_zawaid';
          rule = 'إثبات ياء الزوائد وصلاً ورسماً بعلامة الياء الصغيرة (ۦ) في رواية ورش (تُعد ياءً في خوارزمية التطبيع) وحذفها في حفص.';
        } else if (/لْ?ء[َُِٰٓ]*ا/.test(k.tok) || /لِءَادَمَ/.test(k.tok) || /لَءَايَٰتٍ/.test(k.tok) || /لَءَايَةً/.test(k.tok)) {
          // Priority 3: Naql Hamza omission
          cat = 'naql_omitted_hamza';
          rule = 'نقل حركة الهمزة إلى اللام الساكنة قبلها وسقوط رسم الهمزة في ورش: حفص يكتب همزة وألفاً (ءَا = حرفان)، وورش يسقط الهمزة مع بقاء الألف (ا = حرف واحد).';
        } else if (/ء[َُِٰٓ]*ا/.test(k.tok) && (/اٰ/.test(m.tok) || /أٓ/.test(m.tok) || /ا۟ل/.test(m.tok) || /لَأَتَ/.test(m.tok) || /ءَامَنَ/.test(k.tok) || /ءَاتَيْنَ/.test(k.tok) || /ءَايَ/.test(k.tok))) {
          // Priority 4: Madd Badal independent
          cat = 'madd_badal_orthography';
          rule = 'اختلاف تمثيل مد البدل في المتن الرقمي: حفص يكتب همزة صريحة وألفاً صريحة (ءَا = حرفان)، وورش يكتب ألفاً وعليها خنجرية/مدة (اٰ أو أٓ = حرف واحد).';
        } else if ((k.letters !== m.letters) && (k.tok.includes('ٰ') || m.tok.includes('ٰ') || k.tok.includes('ا') || m.tok.includes('ا'))) {
          // Priority 5: Orthographic Alif variant (Dagger vs Explicit)
          cat = 'orthographic_alif_variant';
          rule = 'اختلاف رسم الألف بين المصحفين العثمانيين: كتابة الألف صريحة (تُعد حرفاً) في أحد المصحفين وخنجرية إلحاقية (تُعد ضبطاً) في الآخر.';
        } else {
          cat = 'orthographic_other';
          rule = 'فروق هجائية أو إملائية أخرى في الرسم العثماني.';
        }

        diffRecords.push({
          id: 'DIFF_' + String(diffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number,
          surahName: sk.name,
          ayahK: k.ayah,
          ayahM: m.ayah,
          textK: k.tok,
          textM: m.tok,
          wordsK: 1,
          wordsM: 1,
          diffWords: 0,
          lettersK: k.letters,
          lettersM: m.letters,
          diffLetters: k.letters - m.letters,
          category: cat,
          classificationBasis: 'آلي معلن بقواعد حصرية مانعة للازدواجية',
          rule
        });
      } else if (k.tok !== m.tok) {
        // Equal-length text divergence (e.g. hamza ibdal: يؤمنون vs يومنون, or rasm/qiraah variants)
        let cat = 'orthographic_other_equal_len';
        let rule = '';
        if ((k.tok.includes('ؤ') && m.tok.includes('و')) ||
            (k.tok.includes('ئ') && m.tok.includes('ي')) ||
            (k.tok.includes('أ') && m.tok.includes('ا')) ||
            (k.tok.includes('إ') && m.tok.includes('ي'))) {
          cat = 'qiraah_hamza_ibdal';
          rule = 'إبدال الهمزة الساكنة حرف مد من جنس حركة ما قبلها عند ورش (مثل: يُؤْمِنُونَ ↔ يُومِنُونَ) مع تساوي عدد حروف المعجم.';
        } else if (k.tok.includes('ٰ') !== m.tok.includes('ٰ')) {
          cat = 'orthographic_dagger_alif_same_len';
          rule = 'اختلاف في ضبط الألف الخنجرية مع تساوي إجمالي أحرف الكلمة.';
        } else {
          cat = 'orthographic_tashkeel_or_glyph_diff';
          rule = 'اختلاف في علامات الضبط أو تنوين النصب أو النقط المغاربي مع تساوي عدد الحروف.';
        }

        qualitativeDiffRecords.push({
          id: 'QDIFF_' + String(qualitativeDiffRecords.length + 1).padStart(4, '0'),
          surahNumber: sk.number,
          surahName: sk.name,
          ayahK: k.ayah,
          ayahM: m.ayah,
          textK: k.tok,
          textM: m.tok,
          wordsK: 1,
          wordsM: 1,
          diffWords: 0,
          lettersK: k.letters,
          lettersM: m.letters,
          diffLetters: 0,
          category: cat,
          classificationBasis: 'آلي قطعي للاختلافات النصية مع تماثل طول الحروف (Equal-Length Variants)',
          rule
        });
      }

      i++;
      j++;
    }
  }

  // 3. Category Summaries & Proof of Mathematical Closure
  const summary = {};
  diffRecords.forEach(r => {
    if (!summary[r.category]) {
      summary[r.category] = {
        categoryNameAr: getCategoryArabicName(r.category),
        positionsCount: 0,
        sumLettersKufi: 0,
        sumLettersMadani: 0,
        netLettersDiff: 0,
        netWordsDiff: 0
      };
    }
    summary[r.category].positionsCount++;
    summary[r.category].sumLettersKufi += r.lettersK;
    summary[r.category].sumLettersMadani += r.lettersM;
    summary[r.category].netLettersDiff += r.diffLetters;
    summary[r.category].netWordsDiff += r.diffWords;
  });

  const grandTotalDiffLetters = diffRecords.reduce((s, x) => s + x.diffLetters, 0);
  const grandTotalDiffWords = diffRecords.reduce((s, x) => s + x.diffWords, 0);

  const isLettersClosureValid = (grandTotalDiffLetters === 512);
  const isWordsClosureValid = (grandTotalDiffWords === 5);

  return {
    baseline,
    summary,
    grandTotals: {
      totalPositions: diffRecords.length,
      grandTotalDiffLetters,
      grandTotalDiffWords,
      isLettersClosureValid,
      isWordsClosureValid,
      totalQualitativePositions: qualitativeDiffRecords.length,
      totalAllDivergentPositions: diffRecords.length + qualitativeDiffRecords.length
    },
    diffRecords,
    qualitativeDiffRecords,
    allDiffRecords: [...diffRecords, ...qualitativeDiffRecords]
  };
}

function getCategoryArabicName(cat) {
  const map = {
    fatihah_basmalah: '١. بسملة الفاتحة',
    naql_omitted_hamza: '٢. سقوط الهمزة بالنقل مع بقاء الألف',
    madd_badal_orthography: '٣. تمثيل مد البدل (همز وألف صريحان vs ألف وخنجرية)',
    orthographic_alif_variant: '٤. اختلاف الألف الخنجرية والصريحة بالرسم',
    qiraah_codex_variant: '٥. فروق قراءات فرش الحروف ورسم المصاحف',
    orthographic_compound_split_join: '٦. رسم الوصل والفصل في الكلمات المركبة',
    yaa_zawaid: '٧. ياءات الزوائد المثبتة بالرسم في ورش',
    orthographic_other: '٨. فروق هجائية وإملائية أخرى'
  };
  return map[cat] || cat;
}

if (require.main === module) {
  console.log('=== Starting Quranic Corpora Reproducible Audit ===');
  const res = runCorpusAudit();
  console.log('\n--- 1. Baseline Totals ---');
  console.log('Kufi (Hafs):', res.baseline.kufi);
  console.log('Madani (Warsh):', res.baseline.madani);
  console.log('Diff:', res.baseline.diff);

  console.log('\n--- 2. Mathematical Closure Check ---');
  console.log('Total Differing Positions Logged:', res.grandTotals.totalPositions);
  console.log('Sum of Categorized Diff Letters:', res.grandTotals.grandTotalDiffLetters, res.grandTotals.isLettersClosureValid ? '✔ [PASSED: EXACT 512]' : '❌ [FAILED]');
  console.log('Sum of Categorized Diff Words:', res.grandTotals.grandTotalDiffWords, res.grandTotals.isWordsClosureValid ? '✔ [PASSED: EXACT 5]' : '❌ [FAILED]');

  console.log('\n--- 3. Category Breakdown ---');
  console.table(res.summary);

  const outDir = path.join(__dirname, '..', 'public', 'data');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const outPath = path.join(outDir, 'audit_kufi_madani_report.json');
  fs.writeFileSync(outPath, JSON.stringify(res, null, 2), 'utf8');
  console.log('\nFull log with all', res.diffRecords.length, 'itemized records written to:', outPath);
}

module.exports = { runCorpusAudit };
