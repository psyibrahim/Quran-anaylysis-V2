import {
  OrthographicPolicyConfig,
  Riwayah,
} from './types';

/**
 * السياسة الإملائية الافتراضية المحافظة:
 * - توحيد ألف الوصل (ٱ → ا) فقط لثبوت انعدام أي تصادم داخلي لها في حفص وورش
 * - الحفاظ على أ، إ، آ، ء منفصلة
 * - الحفاظ على كراسي الهمزة (ؤ، ئ، ٔ، ٕ)
 * - فصل التاء المربوطة عن الهاء
 * - فصل الياء والألف المقصورة والياء الورشية المردودة (ے) افتراضياً لثبوت حدوث دمجات بين كلمات متغايرة عند تحويل ے → ي (مثل اَيُّ / اِے و وَلِيّ / وَلِے)
 * - الحفاظ على الألف الخنجرية والرموز الصغيرة
 */
export const DEFAULT_CONSERVATIVE_POLICY: OrthographicPolicyConfig = {
  alefPolicy: 'wasl_only',
  hamzaSeatPolicy: 'preserve',
  taaMarbutaPolicy: 'separate',
  yaaPolicy: 'preserve',
  daggerAlifPolicy: 'preserve',
  smallLettersPolicy: 'preserve',
};

/**
 * السياسة الإملائية الافتراضية المعتمدة لمختبر الترددات القرآنية:
 * - الألفات وألف الوصل: توحيد جميع الألفات (أ، إ، آ، ٱ ← ا)
 * - كراسي الهمزة: دمج الكراسي في حروفها (ؤ←و، ئ←ي)
 * - التاء المربوطة والهاء: فصل التاء المربوطة عن الهاء (ة ≠ ه)
 * - الياء والألف المقصورة: توحيد الياء الورشية المردودة فقط (ے ← ي)
 * - الألف الخنجرية: التحويل السياقي الموثق للألف الخنجرية
 * - الواو والياء الصغيرتان: تجريد صلة الضمير المتطرفة مع حفظ المتوسطة
 */
export const DEFAULT_LAB_ORTHOGRAPHIC_POLICY: OrthographicPolicyConfig = {
  alefPolicy: 'all_alefs',
  hamzaSeatPolicy: 'merge_to_carrier_unsafe',
  taaMarbutaPolicy: 'separate',
  yaaPolicy: 'warsh_yeh_barree_only',
  daggerAlifPolicy: 'contextual_alif',
  smallLettersPolicy: 'strip_terminal_sila_keep_medial',
};

export function normalizePolicyConfig(
  partial?: Partial<OrthographicPolicyConfig>
): OrthographicPolicyConfig {
  return {
    alefPolicy: partial?.alefPolicy ?? DEFAULT_CONSERVATIVE_POLICY.alefPolicy,
    hamzaSeatPolicy: partial?.hamzaSeatPolicy ?? DEFAULT_CONSERVATIVE_POLICY.hamzaSeatPolicy,
    taaMarbutaPolicy: partial?.taaMarbutaPolicy ?? DEFAULT_CONSERVATIVE_POLICY.taaMarbutaPolicy,
    yaaPolicy: partial?.yaaPolicy ?? DEFAULT_CONSERVATIVE_POLICY.yaaPolicy,
    daggerAlifPolicy: partial?.daggerAlifPolicy ?? DEFAULT_CONSERVATIVE_POLICY.daggerAlifPolicy,
    smallLettersPolicy: partial?.smallLettersPolicy ?? DEFAULT_CONSERVATIVE_POLICY.smallLettersPolicy,
  };
}

/**
 * توليد معرف سياسة حتمي ومستقر يُستخدم لتوثيق السجلات وإبطال الكاش بدقة.
 */
export function buildPolicyId(policy: OrthographicPolicyConfig): string {
  return [
    'ortho:v1',
    `alef=${policy.alefPolicy}`,
    `hamza=${policy.hamzaSeatPolicy}`,
    `taa=${policy.taaMarbutaPolicy}`,
    `yaa=${policy.yaaPolicy}`,
    `dagger=${policy.daggerAlifPolicy}`,
    `small=${policy.smallLettersPolicy}`,
  ].join('|');
}

export function isSamePolicy(
  a: OrthographicPolicyConfig,
  b: OrthographicPolicyConfig
): boolean {
  return buildPolicyId(a) === buildPolicyId(b);
}

/**
 * تطبيق تحويلات الألف الخنجرية السياقية الآمنة والموثقة فقط:
 * 1. حذف الألف الخنجرية بعد الألف المقصورة (عَلَىٰ → على، مُوسَىٰ → موسى)
 * 2. معالجة الواو العثمانية قبل التاء المربوطة/الهاء أو الألف المتطرفة (ٱلصَّلَوٰةَ → ٱلصلاة، ٱلرِّبَوٰا → ٱلربا) مع حفظ سَمَٰوَٰت → سماوات
 * 3. معالجة الألف المتبوعة بألف خنجرية في ورش (اٰمَنَ → آمَن، اٰلِ → آل)
 * 4. كلمات الإملاء القياسي ذات الألف المحذوفة كتابةً (ذَٰلِكَ → ذلك، هَٰذَا → هذا، لَٰكِن → لكن، ٱلرَّحْمَٰن → ٱلرحمن، إِلَٰه → إله)
 * 5. تحويل بقية مواضع الألف الخنجرية إلى ألف صريحة (كِتَٰب → كتاب، مَٰلِك → مالك، قَٰلَ → قال)
 */
function applyContextualDaggerAlif(input: string): string {
  if (!input.includes('\u0670')) return input;

  let s = input;
  // 1. بعد الألف المقصورة
  s = s.replace(/ى\u0670/g, 'ى');
  // 2. الواو العثمانية المنقلبة ألفاً في الصلاة/الزكاة/الحياة/الربا
  s = s.replace(/و\u0670([ةه])/g, 'ا$1');
  s = s.replace(/و\u0670ا$/g, 'ا');
  // 3. صيغة ورش (اٰ) المقابلة للمدة (آ)
  s = s.replace(/ا\u0670/g, 'آ');
  // 4. كلمات حذف الألف القياسية (بما يغطي تعدد اللواصق السابقة مثل أفبهٰذا، ولٰكن)
  s = s.replace(/ذ\u0670ل(ك(?:م[ان]?|ن)?)$/g, 'ذل$1');
  s = s.replace(/^([أإوفبلك]*ه)\u0670(ذ[اه]|ذه|ذن|ؤلا|ولا)/g, '$1$2');
  s = s.replace(/ل\u0670كن/g, 'لكن');
  s = s.replace(/رحم\u0670ن/g, 'رحمن');
  s = s.replace(/^([وفبلك]*(?:إ|أ|ءا|ا))ل\u0670ه/g, '$1له');
  // 5. سائر المواضع تمثل ألف مدّ صريحة
  s = s.replace(/\u0670/g, 'ا');
  return s;
}

/**
 * تجريد واو الصلة المتطرفة بعد هاء الضمير أو ميم الجمع في ورش (لَهُۥ، عَلَيْهِمُۥ)
 * وياء الصلة المتطرفة بعد هاء الضمير (بِهِۦ، هَٰذِهِۦ) فقط،
 * مع الحفاظ الكامل على الواو والياء والنون الصغيرة المتوسطة أو غير الصلة (دَاوُۥدَ، يَسْتَوُۥنَ، ٱلنَّبِيِّۦنَ، يَسْتَحْىِۦ، ٱلدَّاعِۦ، نُۨجِى).
 */
function applyTerminalSilaStripping(input: string): string {
  return input
    .replace(/([هم])\u06E5$/g, '$1')
    .replace(/ه\u06E6$/g, 'ه');
}

export interface OrthographicTransformResult {
  readonly key: string;
  readonly appliedRules: readonly string[];
}

/**
 * تحويل المفتاح الرسومي (Graphic Key) إلى المفتاح الإملائي وفق سياسة التطبيع المحددة،
 * مع تسجيل أسماء القواعد العربية المسؤولة عن التغيير لتوضيح سبب أي دمج أو تصادم.
 */
export function applyOrthographicPolicy(
  graphicKey: string,
  riwayah: Riwayah,
  policy: OrthographicPolicyConfig
): OrthographicTransformResult {
  let key = graphicKey;
  const appliedRules: string[] = [];

  // 1. الألف الخنجرية (سياقياً قبل توحيد الألفات كي تتحول اٰ إلى آ وتخضع لسياسة الألف)
  if (policy.daggerAlifPolicy === 'contextual_alif' && key.includes('\u0670')) {
    const next = applyContextualDaggerAlif(key);
    if (next !== key) {
      key = next;
      appliedRules.push('تحويل سياقي موثق للألف الخنجرية (ٰ)');
    }
  }

  // 2. الهمزات والألفات
  if (policy.alefPolicy === 'wasl_only') {
    if (key.includes('\u0671')) {
      key = key.replace(/\u0671/g, 'ا');
      appliedRules.push('توحيد ألف الوصل (ٱ ← ا)');
    }
  } else if (policy.alefPolicy === 'all_alefs') {
    if (/[أإآٱ]/.test(key)) {
      key = key.replace(/[أإآٱ]/g, 'ا');
      appliedRules.push('توحيد جميع صور الألف (أ، إ، آ، ٱ ← ا)');
    }
  }

  // 3. كراسي الهمزة
  if (policy.hamzaSeatPolicy === 'unify_to_standalone_hamza') {
    if (/[ؤئ\u0654\u0655]/.test(key)) {
      key = key.replace(/[ؤئ\u0654\u0655]/g, 'ء');
      appliedRules.push('توحيد كراسي الهمزة والهمزة التركيبية إلى (ء)');
    }
  } else if (policy.hamzaSeatPolicy === 'merge_to_carrier_unsafe') {
    if (/[ؤئ\u0654\u0655]/.test(key)) {
      key = key
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[\u0654\u0655]/g, '');
      appliedRules.push('دمج كراسي الهمزة في مقاعدها (ؤ←و، ئ←ي، حذف ٔ/ٕ)');
    }
  }

  // 4. التاء المربوطة والهاء
  if (policy.taaMarbutaPolicy === 'unify_to_haa' && key.includes('ة')) {
    key = key.replace(/ة/g, 'ه');
    appliedRules.push('توحيد التاء المربوطة والهاء (ة ← ه)');
  }

  // 5. الياء والألف المقصورة والياء الورشية المردودة
  if (policy.yaaPolicy === 'warsh_yeh_barree_only') {
    if (riwayah === 'warsh' && key.includes('\u06D2')) {
      key = key.replace(/\u06D2/g, 'ي');
      appliedRules.push('توحيد الياء الورشية المردودة (ے ← ي)');
    }
  } else if (policy.yaaPolicy === 'unify_all') {
    if (/[ى\u06D2]/.test(key)) {
      key = key.replace(/[ى\u06D2]/g, 'ي');
      appliedRules.push('توحيد الألف المقصورة والياء المردودة مع الياء (ى، ے ← ي)');
    }
  }

  // 6. الواو والياء الصغيرتان المتطرفتان للصلة
  if (policy.smallLettersPolicy === 'strip_terminal_sila_keep_medial') {
    const next = applyTerminalSilaStripping(key);
    if (next !== key) {
      key = next;
      appliedRules.push('تجريد واو/ياء الصلة المتطرفة مع حفظ المتوسطة');
    }
  }

  return { key, appliedRules };
}

export function describePolicyDifferencesAsReasons(
  basePolicy: OrthographicPolicyConfig,
  candidatePolicy: OrthographicPolicyConfig
): string[] {
  const reasons: string[] = [];
  if (candidatePolicy.alefPolicy !== basePolicy.alefPolicy) {
    if (candidatePolicy.alefPolicy === 'all_alefs') {
      reasons.push('توحيد الألفات (أ، إ، آ، ٱ ← ا)');
    } else if (candidatePolicy.alefPolicy === 'wasl_only') {
      reasons.push('توحيد ألف الوصل (ٱ ← ا)');
    } else {
      reasons.push('فصل الألفات وألف الوصل');
    }
  }
  if (candidatePolicy.hamzaSeatPolicy !== basePolicy.hamzaSeatPolicy) {
    if (candidatePolicy.hamzaSeatPolicy === 'unify_to_standalone_hamza') {
      reasons.push('توحيد كراسي الهمزة إلى همزة على السطر (ء)');
    } else if (candidatePolicy.hamzaSeatPolicy === 'merge_to_carrier_unsafe') {
      reasons.push('دمج كراسي الهمزة في مقاعدها (ؤ←و، ئ←ي)');
    } else {
      reasons.push('الحفاظ على صور كراسي الهمزة');
    }
  }
  if (candidatePolicy.taaMarbutaPolicy !== basePolicy.taaMarbutaPolicy) {
    reasons.push(
      candidatePolicy.taaMarbutaPolicy === 'unify_to_haa'
        ? 'توحيد التاء المربوطة والهاء (ة ← ه)'
        : 'فصل التاء المربوطة عن الهاء'
    );
  }
  if (candidatePolicy.yaaPolicy !== basePolicy.yaaPolicy) {
    if (candidatePolicy.yaaPolicy === 'warsh_yeh_barree_only') {
      reasons.push('توحيد الياء الورشية المردودة (ے ← ي)');
    } else if (candidatePolicy.yaaPolicy === 'unify_all') {
      reasons.push('توحيد الألف المقصورة والياء (ى، ے ← ي)');
    } else {
      reasons.push('فصل الياء والألف المقصورة والياء المردودة');
    }
  }
  if (candidatePolicy.daggerAlifPolicy !== basePolicy.daggerAlifPolicy) {
    reasons.push(
      candidatePolicy.daggerAlifPolicy === 'contextual_alif'
        ? 'التحويل السياقي للألف الخنجرية (ٰ)'
        : 'الحفاظ على الألف الخنجرية'
    );
  }
  if (candidatePolicy.smallLettersPolicy !== basePolicy.smallLettersPolicy) {
    reasons.push(
      candidatePolicy.smallLettersPolicy === 'strip_terminal_sila_keep_medial'
        ? 'تجريد صلة الضمير المتطرفة مع حفظ المتوسطة'
        : 'الحفاظ على الواو والياء الصغيرتين'
    );
  }
  return reasons;
}
