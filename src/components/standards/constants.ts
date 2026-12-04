/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared constants and beginner-friendly Arabic descriptors
 * for the Statistical Standards Lab and Advanced Settings workspace.
 */

import { StatisticalStandardProfile } from '../../types/statisticalStandards';

export type CountingScopeType =
  | 'alphabet_28'
  | 'phonetic_categories'
  | 'hamza_alif'
  | 'laam_alif'
  | 'custom_standards';

export interface LetterAssignmentItem {
  code: string;
  name: string;
  hex: string;
  defaultCat: string;
  desc: string;
}

export const ALL_LETTERS_ASSIGNMENT_LIST: LetterAssignmentItem[] = [
  { code: 'ا', name: 'ألف', hex: 'U+0627', defaultCat: 'alif', desc: 'الألف الأصلية المجردة' },
  { code: 'ب', name: 'باء', hex: 'U+0628', defaultCat: 'baa', desc: 'حرف الباء' },
  { code: 'ت', name: 'تاء', hex: 'U+062A', defaultCat: 'taa', desc: 'حرف التاء' },
  { code: 'ث', name: 'ثاء', hex: 'U+062B', defaultCat: 'thaa', desc: 'حرف الثاء' },
  { code: 'ج', name: 'جيم', hex: 'U+062C', defaultCat: 'jeem', desc: 'حرف الجيم' },
  { code: 'ح', name: 'حاء', hex: 'U+062D', defaultCat: 'haa_pure', desc: 'حرف الحاء' },
  { code: 'خ', name: 'خاء', hex: 'U+062E', defaultCat: 'khaa', desc: 'حرف الخاء' },
  { code: 'د', name: 'دال', hex: 'U+062F', defaultCat: 'daal', desc: 'حرف الدال' },
  { code: 'ذ', name: 'ذال', hex: 'U+0630', defaultCat: 'thaal', desc: 'حرف الذال' },
  { code: 'ر', name: 'راء', hex: 'U+0631', defaultCat: 'raa', desc: 'حرف الراء' },
  { code: 'ز', name: 'زاي', hex: 'U+0632', defaultCat: 'zay', desc: 'حرف الزاي' },
  { code: 'س', name: 'سين', hex: 'U+0633', defaultCat: 'seen', desc: 'حرف السين' },
  { code: 'ش', name: 'شين', hex: 'U+0634', defaultCat: 'sheen', desc: 'حرف الشين' },
  { code: 'ص', name: 'صاد', hex: 'U+0635', defaultCat: 'saad', desc: 'حرف الصاد' },
  { code: 'ض', name: 'ضاد', hex: 'U+0636', defaultCat: 'daad', desc: 'حرف الضاد' },
  { code: 'ط', name: 'طاء', hex: 'U+0637', defaultCat: 'taa_heavy', desc: 'حرف الطاء' },
  { code: 'ظ', name: 'ظاء', hex: 'U+0638', defaultCat: 'zaa_heavy', desc: 'حرف الظاء' },
  { code: 'ع', name: 'عين', hex: 'U+0639', defaultCat: 'ayn', desc: 'حرف العين' },
  { code: 'غ', name: 'غين', hex: 'U+063A', defaultCat: 'ghayn', desc: 'حرف الغين' },
  { code: 'ف', name: 'فاء', hex: 'U+0641', defaultCat: 'faa', desc: 'حرف الفاء' },
  { code: 'ق', name: 'قاف', hex: 'U+0642', defaultCat: 'qaaf', desc: 'حرف القاف' },
  { code: 'ك', name: 'كاف', hex: 'U+0643', defaultCat: 'kaaf', desc: 'حرف الكاف' },
  { code: 'ل', name: 'لام', hex: 'U+0644', defaultCat: 'laam', desc: 'حرف اللام' },
  { code: 'م', name: 'ميم', hex: 'U+0645', defaultCat: 'meem', desc: 'حرف الميم' },
  { code: 'ن', name: 'نون', hex: 'U+0646', defaultCat: 'noon', desc: 'حرف النون' },
  { code: 'ه', name: 'هاء', hex: 'U+0647', defaultCat: 'haa', desc: 'حرف الهاء' },
  { code: 'و', name: 'واو', hex: 'U+0648', defaultCat: 'waw', desc: 'حرف الواو' },
  { code: 'ي', name: 'ياء', hex: 'U+064A', defaultCat: 'yaa', desc: 'حرف الياء' },
  { code: '\u0649', name: 'ألف مقصورة', hex: 'U+0649', defaultCat: 'yaa', desc: 'الألف المقصورة الخالية من النقط' },
  { code: '\u0629', name: 'تاء مربوطة', hex: 'U+0629', defaultCat: 'taa', desc: 'التاء المربوطة وصلاً' },
  { code: '\u0626', name: 'ياء مهموزة', hex: 'U+0626', defaultCat: 'yaa', desc: 'الياء المهموزة (تُسند للياء افتراضياً)' },
  { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624', defaultCat: 'waw', desc: 'الواو المهموزة (تُسند للواو افتراضياً)' },
];

export const HAMZA_ALIF_KEYS = [
  { code: '\u0621', name: 'همزة مفردة على السطر', hex: 'U+0621', example: 'شَيْءٌ، سَمَاءٌ' },
  { code: '\u0623', name: 'ألف مهموزة فوقية', hex: 'U+0623', example: 'أَحَدٌ، سَأَلَ' },
  { code: '\u0625', name: 'ألف مهموزة تحتية', hex: 'U+0625', example: 'إِنَّ، إِذَا' },
  { code: '\u0622', name: 'ألف ممدودة فوقها مدة', hex: 'U+0622', example: 'آمَنَ، قُرْآنٌ' },
  { code: '\u0671', name: 'ألف وصل', hex: 'U+0671', example: 'ٱللَّهِ، ٱلصَّمَدُ' },
  { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624', example: 'يُؤْمِنُ، يَؤُودُهُ' },
  { code: '\u0626', name: 'ياء مهموزة / نبرة', hex: 'U+0626', example: 'سُئِلَ، أَفْئِدَةٍ' },
  { code: '\u0627', name: 'ألف مجردة', hex: 'U+0627', example: 'قَالَ، كِتَابٌ' },
  { code: '\u0672', name: 'ألف بهمزة موجية', hex: 'U+0672', example: 'رسم مصحفي خاص' },
  { code: '\u0673', name: 'ألف بهمزة سفلية', hex: 'U+0673', example: 'رسم مصحفي خاص' },
];

export const SAMPLE_QURANIC_WORDS = [
  { text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', label: 'البسملة كاملة' },
  {
    text: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ',
    label: 'سورة الإخلاص',
  },
  { text: 'مَٰلِكِ يَؤُودُهُ قُرْءَانٌ', label: 'ألف خنجرية وهمزة' },
  { text: 'دَاوُۥدَ عَلَيْهِۦ', label: 'واو صغرى وياء صلة' },
];

export function deriveCountingScopeFromProfile(
  profile: StatisticalStandardProfile
): CountingScopeType {
  if (profile.id === 'preset_baseline_28') return 'alphabet_28';
  if (
    profile.id === 'preset_dotless_categories' ||
    profile.name.includes('غير المنقوطة')
  ) {
    return 'phonetic_categories';
  }
  if (
    profile.id === 'preset_independent_hamza_29' ||
    profile.id === 'preset_hamza_by_seat' ||
    profile.id === 'preset_unified_alif_family'
  ) {
    return 'hamza_alif';
  }
  if (profile.id === 'preset_compound_laam_alif') return 'laam_alif';
  return 'custom_standards';
}

export function getSimpleProfileSummary(profile: StatisticalStandardProfile): string {
  switch (profile.id) {
    case 'preset_baseline_28':
      return 'يعدّ الحروف الهجائية الـ28 كما في الرسم المعتمد، مع إرجاع (ؤ) للواو و(ئ) للياء و(ة) للتاء، دون احتساب الألف الخنجرية.';
    case 'preset_dotless_categories':
      return 'يجمع الحروف المتشابهة في الرسم العتيق بلا نقاط (مثل ب، ت، ث في ٮ) مع عدّ «لا» كوحدة مستقلة وإبقاء النون منفردة.';
    case 'preset_independent_hamza_29':
      return 'يفصل الهمزة المفردة على السطر (ء) في فئة مستقلة رقم 29، مع بقاء الهمزات على الألف والواو والياء في فئاتها.';
    case 'preset_hamza_by_seat':
      return 'يفصل الهمزة المفردة (ء) وحدها، ويُسند كل همزة على حرف إلى مقعدها الرسمي (ؤ للواو، ئ للياء، أ وإ للألف).';
    case 'preset_independent_special_categories':
      return 'يفصل التاء المربوطة (ة) والألف المقصورة (ى) والهمزة على السطر (ء) كفئات مستقلة عن بقية الحروف (31 فئة).';
    case 'preset_compound_laam_alif':
      return 'يعدّ تتابع اللام والألف «لا» داخل الكلمة وحدةً واحدة، ويخصمها من اللام والألف لتجنب العدّ المزدوج.';
    case 'preset_unified_alif_family':
      return 'يضم جميع صور الهمزة والهمزات على المقاعد (ء، أ، إ، آ، ؤ، ئ، ٱ) داخل فئة الألف الواحدة.';
    case 'preset_advanced_phonetic':
      return 'معيار صوتي يفصل الهمزة (ء)، ويعدّ الألف الخنجرية (ٰ) كألف، ويفك الألف الممدودة (آ) إلى ألفين.';
    default:
      return profile.description || 'معيار مخصص بقواعد معدّلة عن المعيار الأصلي.';
  }
}

export function getProfileOriginLabel(
  profile: StatisticalStandardProfile,
  isBaselineActive: boolean
): string {
  if (isBaselineActive) return 'معيار مرجعي (الكانوني)';
  if (profile.isBuiltIn) return 'معيار مرجعي جاهز';
  return 'معيار مخصص';
}

export type StandardKind = 'default' | 'dotless' | 'custom' | 'preset';

export interface StandardDisplayMeta {
  kind: StandardKind;
  displayName: string;
  shortLabel: string;
  typeLabel: string;
}

export function getStandardDisplayMeta(
  profile: StatisticalStandardProfile
): StandardDisplayMeta {
  if (profile.id === 'preset_baseline_28') {
    return {
      kind: 'default',
      displayName: 'المعيار الافتراضي',
      shortLabel: 'الافتراضي',
      typeLabel: 'افتراضي',
    };
  }
  if (profile.id === 'preset_dotless_categories') {
    return {
      kind: 'dotless',
      displayName: 'معيار بدون تنقيط',
      shortLabel: 'بدون تنقيط',
      typeLabel: 'بدون تنقيط',
    };
  }
  if (!profile.isBuiltIn) {
    return {
      kind: 'custom',
      displayName: profile.name,
      shortLabel: profile.name,
      typeLabel: 'معيار مخصص',
    };
  }
  return {
    kind: 'preset',
    displayName: profile.name,
    shortLabel: profile.name,
    typeLabel: 'معيار متقدم',
  };
}
