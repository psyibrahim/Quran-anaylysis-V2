import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  analyzeSurahPhoneticUnits,
  analyzeWordPhoneticUnits,
  type PhoneticAnalysisResult,
  type PhoneticUnit,
} from '../src/utils/phoneticUnits';
import {
  buildPhoneticUnitsCsvContent,
  buildPhoneticUnitsRadarViewModel,
  buildSurahVsCorpusComparisonRows,
  clearHafsCorpusPhoneticComparisonCache,
  computePhoneticUnitsFilterFacets,
  DEFAULT_PHONETIC_UNITS_FILTER_STATE,
  filterPhoneticUnitRecords,
  getOrComputeHafsCorpusPhoneticSummary,
  inspectPhoneticUnitWordAndAyah,
  mapPhoneticAnalysisToRadarViewModel,
} from '../src/utils/phoneticUnitsAdapter';
import { analyzeSurahTajweed, calculatePhoneticStats, clearTajweedAnalysisCache } from '../src/utils/phonetics';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { PhoneticRadarAnalysis } from '../src/components/PhoneticRadarAnalysis';
import { PhoneticUnitsExplorer } from '../src/components/PhoneticUnitsExplorer';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';

function loadJson<T>(relPath: string): T {
  const fullPath = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const raw = loadJson<QuranSurahCorpus[] | { surahs: QuranSurahCorpus[] }>(relPath);
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const HAFS_SURAHS = loadJson<SurahData[]>('src/data/surahs_fatihah.json');
const HAFS_LETTER_STATS = loadJson<LetterStatsData>('src/data/letterStats_fatihah.json');

function getSurahAyahs(surahNum: number) {
  const surah = HAFS_CORPUS.find((s) => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  return surah.ayahs;
}

function getSurahMeta(surahNum: number): SurahData {
  const surah = HAFS_SURAHS.find((s) => s.number === surahNum);
  assert.ok(surah, `Surah metadata ${surahNum} must exist`);
  return surah;
}

function makeMockUnit(overrides: Partial<PhoneticUnit>): PhoneticUnit {
  return {
    id: 'mock-unit',
    kind: 'consonant',
    phoneme: 'ب',
    orthographicBase: 'ب',
    rawSegment: 'بَ',
    originalMarks: ['َ'],
    origin: 'base_consonant',
    isRealized: true,
    sourceLetterIndex: 0,
    geminationRole: 'none',
    position: {
      surahNumber: 1,
      verseNumber: 1,
      wordIndex: 0,
      wordText: 'بَ',
      slotIndex: 0,
      isAyahStart: true,
      isAyahEnd: true,
      utteranceWordRole: 'single',
    },
    appliedContext: {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida',
    },
    nasalOverlay: {
      hasKhayshoomOverlap: false,
      ghunnahSource: 'none',
    },
    ...overrides,
  };
}

function makeMinimalResult(units: PhoneticUnit[]): PhoneticAnalysisResult {
  return {
    scope: 'surah',
    surahNumber: 1,
    isSupported: true,
    appliedContext: {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida',
      excludeMuqattaat: true,
    },
    totalWordsProcessed: 1,
    ignoredEditorialMarksCount: 0,
    units,
    summary: {
      totalUnitsEmitted: units.length,
      realizedUnitsCount: units.filter((u) => u.isRealized).length,
      byKind: {
        consonant: units.filter((u) => u.kind === 'consonant').length,
        long_vowel: units.filter((u) => u.kind === 'long_vowel').length,
        short_vowel: units.filter((u) => u.kind === 'short_vowel').length,
        leen: units.filter((u) => u.kind === 'leen').length,
        hamzat_wasl_realized: units.filter((u) => u.kind === 'hamzat_wasl' && u.isRealized).length,
        hamzat_wasl_dropped: units.filter((u) => u.kind === 'hamzat_wasl' && !u.isRealized).length,
        silent: units.filter((u) => u.kind === 'silent').length,
        unresolved: units.filter((u) => u.kind === 'unresolved').length,
        excluded: units.filter((u) => u.kind === 'excluded').length,
      },
      consonantCounts: {},
      longVowelCounts: {},
      shortVowelCounts: {},
      leenCounts: {},
      hamzatWasl: {
        realized: units.filter((u) => u.kind === 'hamzat_wasl' && u.isRealized).length,
        dropped: units.filter((u) => u.kind === 'hamzat_wasl' && !u.isRealized).length,
      },
      khayshoomOverlapCount: 0,
      unresolvedCount: units.filter((u) => u.kind === 'unresolved').length,
      excludedCount: units.filter((u) => u.kind === 'excluded').length,
      unresolvedBreakdown: [],
      excludedBreakdown: [],
    },
  };
}

function installMiniDom() {
  const saved: Record<string, any> = {};
  for (const key of [
    'window',
    'document',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLTextAreaElement',
    'HTMLIFrameElement',
    'HTMLButtonElement',
    'HTMLDivElement',
    'HTMLSpanElement',
    'SVGElement',
    'Element',
    'Node',
    'NodeFilter',
    'getComputedStyle',
    'ResizeObserver',
    'MutationObserver',
    'localStorage',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'URL',
    'Blob',
    'IS_REACT_ACT_ENVIRONMENT',
  ]) {
    saved[key] = (globalThis as any)[key];
  }

  class MockNode {
    nodeType: number;
    nodeName: string;
    nodeValue: string | null = null;
    parentNode: MockNode | null = null;
    childNodes: MockNode[] = [];
    ownerDocument: any = null;
    constructor(t: number, n: string) {
      this.nodeType = t;
      this.nodeName = n;
    }
    appendChild(c: MockNode) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.childNodes.push(c);
      return c;
    }
    insertBefore(n: MockNode, ref: MockNode | null) {
      if (!ref) return this.appendChild(n);
      if (n.parentNode) n.parentNode.removeChild(n);
      const i = this.childNodes.indexOf(ref);
      n.parentNode = this;
      if (i === -1) this.childNodes.push(n);
      else this.childNodes.splice(i, 0, n);
      return n;
    }
    removeChild(c: MockNode) {
      const i = this.childNodes.indexOf(c);
      if (i >= 0) {
        this.childNodes.splice(i, 1);
        c.parentNode = null;
      }
      return c;
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const i = this.parentNode.childNodes.indexOf(this);
      return i >= 0 && i + 1 < this.parentNode.childNodes.length
        ? this.parentNode.childNodes[i + 1]
        : null;
    }
    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(v: string) {
      this.childNodes = [];
      if (v) {
        const t = new MockNode(3, '#text');
        t.nodeValue = String(v);
        t.ownerDocument = this.ownerDocument;
        this.appendChild(t);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {};
    listeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    clientWidth = 1000;
    clientHeight = 700;
    value = '';
    selected = false;
    constructor(tag: string, doc: any) {
      super(1, tag.toUpperCase());
      this.tagName = tag.toUpperCase();
      this.ownerDocument = doc;
    }
    get options(): MockElement[] {
      const result: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c instanceof MockElement) {
            if (c.tagName === 'OPTION') result.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return result;
    }
    set className(v: string) {
      this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }
    get className() {
      return Array.from(this._classes).join(' ');
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === 'class') this.className = v;
      if (k === 'value') this.value = String(v);
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    addEventListener(t: string, fn: Function) {
      if (!this.listeners.has(t)) this.listeners.set(t, new Set());
      this.listeners.get(t)!.add(fn);
    }
    removeEventListener(t: string, fn: Function) {
      this.listeners.get(t)?.delete(fn);
    }
    dispatchEvent(event: any): boolean {
      const evt = event || {};
      if (!evt.target) evt.target = this;
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          evt.currentTarget = cur;
          const s = cur.listeners.get(evt.type);
          if (s) for (const fn of Array.from(s)) fn.call(cur, evt);
        }
        if (evt.cancelBubble) break;
        cur = evt.bubbles ? cur.parentNode : null;
      }
      return !evt.defaultPrevented;
    }
    getBoundingClientRect() {
      return {
        top: 0,
        left: 0,
        bottom: 700,
        right: 1000,
        width: 1000,
        height: 700,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
    }
    getClientRects() {
      return [this.getBoundingClientRect()];
    }
    click() {
      this.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        preventDefault() {},
        stopPropagation() {},
      });
    }
    scrollIntoView() {}
    focus() {}
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
    }
  }

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement: (t: string) => new MockElement(t, doc),
    createElementNS: (_ns: string, t: string) => new MockElement(t, doc),
    createTextNode: (txt: string) => {
      const n = new MockNode(3, '#text');
      n.nodeValue = String(txt);
      n.ownerDocument = doc;
      return n;
    },
    createComment: (txt: string) => {
      const n = new MockNode(8, '#comment');
      n.nodeValue = String(txt);
      n.ownerDocument = doc;
      return n;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);

  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, String(v)),
    removeItem: (k: string) => storage.delete(k),
    clear: () => storage.clear(),
  };

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    HTMLButtonElement: MockElement,
    HTMLDivElement: MockElement,
    HTMLSpanElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    matchMedia: () => ({
      matches: true,
      media: '',
      addEventListener() {},
      removeEventListener() {},
    }),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({
      direction: 'rtl',
      display: 'block',
      width: '1000px',
      height: '700px',
      getPropertyValue: () => '0px',
    }),
  };
  doc.defaultView = mockWindow;

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).HTMLButtonElement = MockElement;
  (globalThis as any).HTMLDivElement = MockElement;
  (globalThis as any).HTMLSpanElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).requestAnimationFrame = (cb: Function) => {
    cb(0);
    return 1;
  };
  (globalThis as any).cancelAnimationFrame = () => {};
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const findAll = (root: MockNode, pred: (el: MockElement) => boolean): MockElement[] => {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  };

  return {
    doc,
    findAll,
    click: (el: MockElement) =>
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        preventDefault() {},
        stopPropagation() {},
      }),
    restore: () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
    },
  };
}

// ============================================================================
// 1. مطابقة الملخص والمرشحات وعقد السجلات (Adapter & Filtering)
// ============================================================================

test('1.1 إتاحة سجلات الوحدات مطابقة لمخرجات المحرك وحساب facets المتزامنة', () => {
  const fatihahAyahs = getSurahAyahs(1);
  const raw = analyzeSurahPhoneticUnits(fatihahAyahs, 1, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    excludeMuqattaat: true,
  });
  const vm = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  assert.equal(vm.units.length, raw.units.length);
  assert.equal(vm.units.length, vm.totalUnitsEmitted);

  const facets = computePhoneticUnitsFilterFacets(vm.units);
  assert.equal(facets.kindCounts.consonant, vm.byKind.consonant);
  assert.equal(facets.kindCounts.long_vowel, vm.byKind.long_vowel);
  assert.equal(facets.kindCounts.short_vowel, vm.byKind.short_vowel);
  assert.equal(facets.kindCounts.leen, vm.byKind.leen);
  assert.equal(
    facets.kindCounts.hamzat_wasl,
    vm.hamzatWasl.realized + vm.hamzatWasl.dropped
  );
  assert.equal(facets.kindCounts.silent, vm.silentCount);
  assert.equal(facets.kindCounts.unresolved, vm.unresolved.totalCount);
  assert.equal(facets.kindCounts.excluded, vm.excluded.totalCount);

  // تحقق التصفية حسب كل نوع
  const leenFiltered = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    kind: 'leen',
  });
  assert.equal(leenFiltered.length, vm.leen.total);

  // تحقق التصفية حسب الآية والبحث بالكلمة ورقم الآية (بما فيها الأرقام الهندية)
  const verse3Units = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    verseNumber: 3,
  });
  assert.ok(verse3Units.length > 0);
  assert.ok(verse3Units.every((u) => u.position.verseNumber === 3));

  const searchVerseArabicIndic = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    searchQuery: '٣',
  });
  assert.equal(searchVerseArabicIndic.length, verse3Units.length);

  const searchWord = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    searchQuery: 'الرحمن',
  });
  assert.ok(searchWord.length > 0);
  assert.ok(searchWord.every((u) => u.position.verseNumber === 1 || u.position.verseNumber === 3));

  // البحث عن الصوت المستنتج
  const searchPhoneme = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    kind: 'leen',
    phoneme: 'ي',
  });
  assert.equal(searchPhoneme.length, vm.leen.yaa);
});

// ============================================================================
// 2. دقة تجميع الكلمة والآية، ترتيب slotIndex، وعدم إسقاط المتماثلات المتجاورة
// ============================================================================

test('2.1 تجميع الكلمة والآية بترتيب slotIndex مع صون الوحدات متعددة الخانة وكلمات اللين والمثلين المتجاورين', () => {
  // أ. كلمة سُنَنَ من آل عمران (سورة 3 الآية 137) — متماثلان متجاوران: ن ثم ن
  const aalImranAyahs = getSurahAyahs(3);
  const aalImranVm = buildPhoneticUnitsRadarViewModel(aalImranAyahs, 3, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const sunanUnit = aalImranVm.units.find(
    (u) => u.position.verseNumber === 137 && u.position.wordText.includes('سُنَن')
  );
  assert.ok(sunanUnit, 'يجب العثور على كلمة سُنَنَ في آل عمران 137');
  const sunanInspection = inspectPhoneticUnitWordAndAyah(
    aalImranVm.units,
    sunanUnit,
    aalImranAyahs
  );
  const sunanConsonants = sunanInspection.wordUnits.filter((u) => u.effectiveKind === 'consonant');
  const noonCount = sunanConsonants.filter((u) => u.phoneme === 'ن').length;
  assert.equal(noonCount, 2, 'يجب ألا تُسقط إحدى النونين المتجاورتين في سُنَنَ');
  // التحقق من ترتيب slotIndex تصاعدياً
  for (let i = 1; i < sunanInspection.wordUnits.length; i++) {
    assert.ok(
      sunanInspection.wordUnits[i].position.slotIndex >=
        sunanInspection.wordUnits[i - 1].position.slotIndex
    );
  }
  assert.equal(
    sunanInspection.ayahTokens.filter((t) => t.isTargetWord).length,
    1,
    'يجب تمييز الكلمة المستهدفة بدقة داخل نص الآية'
  );

  // ب. التحقق من وُجُوهُهُمْ في سورة 3 الآية 106 (تعدد الهاء والميم)
  const wujuhUnit = aalImranVm.units.find(
    (u) => u.position.verseNumber === 106 && u.position.wordText.includes('وُجُوهُهُم')
  );
  assert.ok(wujuhUnit, 'يجب العثور على وُجُوهُهُمْ');
  const wujuhInspect = inspectPhoneticUnitWordAndAyah(
    aalImranVm.units,
    wujuhUnit,
    aalImranAyahs
  );
  const haCount = wujuhInspect.wordUnits.filter(
    (u) => u.effectiveKind === 'consonant' && u.phoneme === 'ه'
  ).length;
  assert.equal(haCount, 2, 'يجب بقاء كلتا الهاءين المتجاورتين في وُجُوهُهُمْ');

  // ج. كلمات اللين المستعادة (قريش 106: خَوْفٍ / الْبَيْتِ)
  const qurayshAyahs = getSurahAyahs(106);
  const qurayshVm = buildPhoneticUnitsRadarViewModel(qurayshAyahs, 106, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const khawfLeen = qurayshVm.units.find(
    (u) => u.effectiveKind === 'leen' && u.position.wordText.includes('خَوْف')
  );
  assert.ok(khawfLeen && khawfLeen.phoneme === 'و');
  const baytLeen = qurayshVm.units.find(
    (u) => u.effectiveKind === 'leen' && u.position.wordText.includes('ٱلْبَيْتِ')
  );
  assert.ok(baytLeen && baytLeen.phoneme === 'ي');

  // د. تحقق تعدد الوحدات في الخانة الواحدة (المشدد ينتج وحدتين في نفس slotIndex)
  const fatihahAyahs = getSurahAyahs(1);
  const fatihahVm = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const bismAllahUnit = fatihahVm.units.find(
    (u) => u.position.verseNumber === 1 && u.geminationRole === 'first_sakin'
  );
  assert.ok(bismAllahUnit);
  const gemWordInspect = inspectPhoneticUnitWordAndAyah(
    fatihahVm.units,
    bismAllahUnit,
    fatihahAyahs
  );
  assert.ok(
    gemWordInspect.slots.some((s) => s.units.length >= 2),
    'يجب تجميع الوحدات المتعددة داخل الخانة الواحدة حسب slotIndex'
  );
});

// ============================================================================
// 3. عدم تحويل unresolved/silent/excluded/contract-violating إلى realized
// ============================================================================

test('3.1 حفظ حالة عدم الحسم وعزل الوحدات المخالفة للعقد دون تحويلها إلى محققة أبداً', () => {
  const units: PhoneticUnit[] = [
    makeMockUnit({
      id: 'valid-consonant',
      kind: 'consonant',
      phoneme: 'ق',
      isRealized: true,
      rawSegment: 'قَ',
    }),
    makeMockUnit({
      id: 'engine-unresolved',
      kind: 'unresolved',
      phoneme: null,
      isRealized: false,
      origin: 'noon_ikhfa',
      reason: 'الإخفاء الحقيقي موضع خلاف تفصيلي',
      rawSegment: 'ن',
      nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_ikhfa' },
    }),
    makeMockUnit({
      id: 'engine-silent',
      kind: 'silent',
      phoneme: null,
      isRealized: false,
      origin: 'zero_circle_silent_letter',
      rawSegment: 'ا۟',
    }),
    makeMockUnit({
      id: 'engine-excluded',
      kind: 'excluded',
      phoneme: null,
      isRealized: false,
      origin: 'muqattaat_opening',
      reason: 'فواتح مقطعة مستثناة',
      rawSegment: 'الٓمٓ',
    }),
    makeMockUnit({
      id: 'bad-contract-realized-silent',
      kind: 'silent',
      phoneme: 'ا',
      isRealized: true,
      rawSegment: 'ا',
    }),
    makeMockUnit({
      id: 'bad-contract-missing-phoneme',
      kind: 'long_vowel',
      phoneme: null,
      isRealized: true,
      rawSegment: 'ا',
    }),
  ];

  const vm = mapPhoneticAnalysisToRadarViewModel(makeMinimalResult(units), 'verse_endings');

  assert.equal(vm.units.length, 6);
  assert.equal(vm.unresolved.adapterFallbackCount, 2);

  const byId = new Map(vm.units.map((u) => [u.id, u]));
  assert.equal(byId.get('valid-consonant')!.effectiveIsRealized, true);

  for (const nonRealizedId of [
    'engine-unresolved',
    'engine-silent',
    'engine-excluded',
    'bad-contract-realized-silent',
    'bad-contract-missing-phoneme',
  ]) {
    const rec = byId.get(nonRealizedId)!;
    assert.equal(
      rec.effectiveIsRealized,
      false,
      `لا يجوز أبداً تحويل ${nonRealizedId} إلى وحدة محققة`
    );
  }

  assert.equal(byId.get('bad-contract-realized-silent')!.effectiveKind, 'unresolved');
  assert.equal(byId.get('bad-contract-realized-silent')!.isAdapterIsolated, true);
  assert.equal(byId.get('bad-contract-realized-silent')!.kind, 'silent', 'الحقول الأصلية لا تُعدل');
  assert.ok(byId.get('bad-contract-realized-silent')!.adapterIsolationReason);

  // التحقق من عدم ظهورها في مرشح المحققة
  const realizedOnly = filterPhoneticUnitRecords(vm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    realization: 'realized',
  });
  assert.equal(realizedOnly.length, 1);
  assert.equal(realizedOnly[0].id, 'valid-consonant');
});

// ============================================================================
// 4. تصدير CSV المستقل واحترامه للمرشحات النشطة
// ============================================================================

test('4.1 تصدير CSV للوحدات الصوتية يحترم المرشحات النشطة ويميز الوحدات المعزولة', () => {
  const qurayshVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(106), 106, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const leenUnits = filterPhoneticUnitRecords(qurayshVm.units, {
    ...DEFAULT_PHONETIC_UNITS_FILTER_STATE,
    kind: 'leen',
  });
  assert.equal(leenUnits.length, qurayshVm.leen.total);

  const csv = buildPhoneticUnitsCsvContent(leenUnits, {
    surahNumber: 106,
    surahName: 'قريش',
    riwayahLabel: 'حفص عن عاصم',
    pauseMode: 'waqf',
    startMode: 'ibtida',
  });

  const lines = csv.split('\r\n');
  // سطر بيانات وصفية + سطر ترويسة + عدد الوحدات المصفاة
  assert.equal(lines.length, 2 + leenUnits.length);
  assert.ok(csv.includes('مختبر الوحدات الصوتية النصية'));
  assert.ok(csv.includes('حرف لين'));
  assert.ok(csv.includes('ترتيب الوحدة داخل الكلمة'));
  assert.ok(csv.includes('القاعدة المفسرة'));
  assert.ok(csv.includes('حالة النطق الصوتي'));
  assert.equal(csv.includes('لين (leen)'), false);
  assert.equal(csv.includes('الشدة'), false, 'CSV مستقل تماماً عن تبويب الصفات');
});

// ============================================================================
// 5. المقارنة الإحصائية الكسولة والمخزنة مؤقتاً (114 سورة حفص)
// ============================================================================

test('5.1 المقارنة الإحصائية على المصحف الكامل (114 سورة حفص فقط) كسولة ومخزنة بالذاكرة ولا تقبل ورش', () => {
  clearHafsCorpusPhoneticComparisonCache();

  // رفض ورش وغير المحددة
  const warshComp = getOrComputeHafsCorpusPhoneticSummary(HAFS_CORPUS, {
    riwayah: 'warsh',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(warshComp.isAvailable, false);
  assert.equal(warshComp.totalUnitsEmitted, 0);

  // حساب مصحف حفص الكامل (114 سورة)
  const comp1 = getOrComputeHafsCorpusPhoneticSummary(HAFS_CORPUS, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(comp1.isAvailable, true);
  assert.equal(comp1.totalSurahsAnalyzed, 114);
  assert.equal(comp1.leen.total, 5734);
  assert.equal(comp1.leen.waw, 2445);
  assert.equal(comp1.leen.yaa, 3289);

  // الاستدعاء الثاني يجب أن يرجع نفس الكائن المخزن بالذاكرة فوراً
  const t0 = performance.now();
  const comp2 = getOrComputeHafsCorpusPhoneticSummary(HAFS_CORPUS, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const dt = performance.now() - t0;
  assert.strictEqual(comp2, comp1, 'يجب إرجاع النتيجة المخزنة بالذاكرة دون إعادة التحليل');
  assert.ok(dt < 5);

  const fatihahVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(1), 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const rows = buildSurahVsCorpusComparisonRows(fatihahVm, comp1);
  assert.equal(rows.length, 9);
  const leenRow = rows.find((r) => r.key === 'leen')!;
  assert.equal(leenRow.surahCount, fatihahVm.leen.total);
  assert.equal(leenRow.corpusCount, 5734);
  assert.ok(leenRow.contributionPct > 0);
});

// ============================================================================
// 6. تفاعل واجهة PhoneticUnitsExplorer: الصفحات، الاختيار، القارئ، المقارنة
// ============================================================================

test('6.1 التفاعل داخل PhoneticUnitsExplorer: تقسيم الصفحات، فحص الكلمة والآية، فتح القارئ، والمقارنة', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);
  const readerCalls: Array<{ s: number; v?: number }> = [];

  const baqarahAyahs = getSurahAyahs(2);
  const baqarahVm = buildPhoneticUnitsRadarViewModel(baqarahAyahs, 2, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(PhoneticUnitsExplorer, {
            viewModel: baqarahVm,
            surah: getSurahMeta(2),
            ayahs: baqarahAyahs,
            pauseMode: 'verse_endings',
            corpus: HAFS_CORPUS,
            onOpenInReader: (s: number, v?: number) => {
              readerCalls.push({ s, v });
            },
          })
        );
      });
    });

    // التحقق من عدم عرض كل وحدات سورة البقرة دفعة واحدة (25 وحدة فقط في الصفحة الأولى)
    const rowsPage1 = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid')?.startsWith('phonetic-unit-row-') ?? false
    );
    assert.equal(rowsPage1.length, 25, 'يجب ألا تُعرض جميع وحدات البقرة دفعة واحدة');
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-pagination-info')[0]
        .textContent.includes('صفحة 1 من')
    );

    // الانتقال للصفحة 2
    const nextBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-next-page'
    )[0];
    await act(async () => {
      dom.click(nextBtn);
    });
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-pagination-info')[0]
        .textContent.includes('صفحة 2 من')
    );

    // تصفية نوع excluded (الٓمٓ في أول البقرة)
    const excludedBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'kind-filter-excluded'
    )[0];
    await act(async () => {
      dom.click(excludedBtn);
    });
    const excludedRows = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid')?.startsWith('phonetic-unit-row-') ?? false
    );
    assert.equal(excludedRows.length, 1);
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-inspector')[0]
        .textContent.includes('الٓمٓ')
    );

    // فتح الآية في القارئ من لوحة الفحص
    const openReaderBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-open-reader'
    )[0];
    assert.ok(openReaderBtn);
    await act(async () => {
      dom.click(openReaderBtn);
    });
    assert.deepEqual(readerCalls, [{ s: 2, v: 1 }]);

    // تفعيل المقارنة الإحصائية مع المصحف الكامل
    const compToggle = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-comparison-toggle'
    )[0];
    await act(async () => {
      dom.click(compToggle);
    });
    const compPanel = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-comparison'
    )[0];
    assert.ok(compPanel);
    assert.ok(compPanel.textContent.includes('114 سورة'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('6.2 الواجهة العربية تخلو من المصطلحات البرمجية والإنجليزية وتدعم دليل المفاهيم والتفاصيل العلمية الاختيارية', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  const fatihahAyahs = getSurahAyahs(1);
  const fatihahVm = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  const forbiddenTerms = [
    'effectiveKind',
    'effectiveIsRealized',
    'slotIndex',
    'sourceLetterIndex',
    'continuous',
    'long_vowel',
    'short_vowel',
    'hamzat_wasl',
    'unresolved',
    'excluded',
    'orthographicBase',
    'base_consonant',
    'muqattaat_opening',
    'utteranceWordRole',
    'ghunnahSource',
    'pause:',
    'start:',
    'ID:',
    'CSV',
  ];

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(PhoneticUnitsExplorer, {
            viewModel: fatihahVm,
            surah: getSurahMeta(1),
            ayahs: fatihahAyahs,
            pauseMode: 'verse_endings',
            corpus: HAFS_CORPUS,
          })
        );
      });
    });

    const defaultText = container.textContent;
    for (const term of forbiddenTerms) {
      assert.equal(
        defaultText.includes(term),
        false,
        `لا يجوز ظهور المصطلح التقني أو الإنجليزي "${term}" في الواجهة الافتراضية`
      );
    }

    // فتح دليل المفاهيم الموجز
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-quick-guide').length,
      0
    );
    const guideBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-guide-toggle'
    )[0];
    assert.ok(guideBtn);
    await act(async () => {
      dom.click(guideBtn);
    });
    const quickGuide = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-quick-guide'
    )[0];
    assert.ok(quickGuide);
    assert.ok(quickGuide.textContent.includes('الحرف الأصلي'));
    assert.ok(quickGuide.textContent.includes('الوحدة الصوتية المستنتجة'));
    assert.ok(quickGuide.textContent.includes('غير محسوم'));
    assert.ok(quickGuide.textContent.includes('مستبعد من التحليل'));

    // فتح التفاصيل العلمية والفنية في لوحة الفحص
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-advanced-details').length,
      0
    );
    const advBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-advanced-details-toggle'
    )[0];
    assert.ok(advBtn);
    await act(async () => {
      dom.click(advBtn);
    });
    const advPanel = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-advanced-details'
    )[0];
    assert.ok(advPanel);
    assert.ok(advPanel.textContent.includes('موضع الكلمة في الجملة القرائية'));
    assert.ok(advPanel.textContent.includes('حكم الغنة التفصيلي'));
    for (const jsField of ['effectiveKind', 'effectiveIsRealized', 'utteranceWordRole', 'ghunnahSource']) {
      assert.equal(advPanel.textContent.includes(jsField), false);
    }
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

// ============================================================================
// 7. عدم وجود أي تراجع في المحركات القائمة وثوابت اللين في المصحف
// ============================================================================

test('7.1 لا تراجع في calculatePhoneticStats وanalyzeSurahTajweed وثابت اللين 5734 = 2445 + 3289', () => {
  clearTajweedAnalysisCache();
  const fatihahAyahs = getSurahAyahs(1);
  const tajweedBefore = analyzeSurahTajweed(fatihahAyahs, 1, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs',
  });
  const statsBefore = calculatePhoneticStats(HAFS_SURAHS[0].letters.plainCounts);

  const comp = getOrComputeHafsCorpusPhoneticSummary(HAFS_CORPUS, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(comp.leen.total, 5734);
  assert.equal(comp.leen.waw, 2445);
  assert.equal(comp.leen.yaa, 3289);

  clearTajweedAnalysisCache();
  const tajweedAfter = analyzeSurahTajweed(fatihahAyahs, 1, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs',
  });
  const statsAfter = calculatePhoneticStats(HAFS_SURAHS[0].letters.plainCounts);
  assert.deepEqual(tajweedAfter, tajweedBefore);
  assert.deepEqual(statsAfter, statsBefore);

  // تحقق أن تحليل الكلمة المفردة في المحرك لم يتغير
  const wRes = analyzeWordPhoneticUnits('ٱلْحَمْدُ', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    position: {
      surahNumber: 1,
      verseNumber: 2,
      wordIndex: 0,
      wordText: 'ٱلْحَمْدُ',
      isAyahStart: true,
      isAyahEnd: false,
      utteranceWordRole: 'initial',
    },
  });
  assert.ok(wRes.units.some((u) => u.kind === 'hamzat_wasl' && u.isRealized));
});
