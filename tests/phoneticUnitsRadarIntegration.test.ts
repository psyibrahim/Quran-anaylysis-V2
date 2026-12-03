import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  analyzeSurahPhoneticUnits,
  type PhoneticAnalysisResult,
  type PhoneticUnit,
} from '../src/utils/phoneticUnits';
import {
  buildPhoneticUnitsRadarViewModel,
  mapPhoneticAnalysisToRadarViewModel,
  mapRadarPauseModeToPhoneticContext,
  PHONETIC_UNITS_METHODOLOGY_NOTICE,
} from '../src/utils/phoneticUnitsAdapter';
import {
  analyzeSurahTajweed,
  calculatePhoneticStats,
  clearTajweedAnalysisCache,
} from '../src/utils/phonetics';
import { computeSimilarityMatrix } from '../src/utils/similarityMatrixEngine';
import { calculatePhoneticSimilarity } from '../src/utils/similarityMetrics';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { PhoneticRadarAnalysis } from '../src/components/PhoneticRadarAnalysis';
import { LettersLab, type LettersViewMode } from '../src/components/LettersLab';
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
const WARSH_SURAHS = loadJson<SurahData[]>('src/data/madani/surahs_madani.json');
const HAFS_LETTER_STATS = loadJson<LetterStatsData>('src/data/letterStats_fatihah.json');
const WARSH_LETTER_STATS = loadJson<LetterStatsData>('src/data/madani/letterStats_madani.json');

function getSurahAyahs(surahNum: number) {
  const surah = HAFS_CORPUS.find((s) => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist in Hafs corpus`);
  return surah.ayahs;
}

function makeMockUnit(overrides: Partial<PhoneticUnit>): PhoneticUnit {
  return {
    id: 'mock-1',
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

function makeMinimalAnalysisResult(units: PhoneticUnit[]): PhoneticAnalysisResult {
  const byKind = {
    consonant: 0,
    long_vowel: 0,
    short_vowel: 0,
    leen: 0,
    hamzat_wasl_realized: 0,
    hamzat_wasl_dropped: 0,
    silent: 0,
    unresolved: 0,
    excluded: 0,
  };
  for (const u of units) {
    if (u.kind === 'hamzat_wasl') {
      if (u.isRealized) byKind.hamzat_wasl_realized++;
      else byKind.hamzat_wasl_dropped++;
    } else if (u.kind in byKind) {
      (byKind as any)[u.kind]++;
    }
  }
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
      byKind,
      consonantCounts: {},
      longVowelCounts: {},
      shortVowelCounts: {},
      leenCounts: {},
      hamzatWasl: {
        realized: byKind.hamzat_wasl_realized,
        dropped: byKind.hamzat_wasl_dropped,
      },
      khayshoomOverlapCount: units.filter((u) => u.nasalOverlay.hasKhayshoomOverlap).length,
      unresolvedCount: byKind.unresolved,
      excludedCount: byKind.excluded,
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
    _value = '';
    selected = false;
    constructor(tag: string, doc: any) {
      super(1, tag.toUpperCase());
      this.tagName = tag.toUpperCase();
      this.ownerDocument = doc;
    }
    get value(): string {
      if (this.tagName === 'SELECT') {
        const chosen = this.options.find((o) => o.selected);
        if (chosen) return chosen._value;
      }
      return this._value;
    }
    set value(v: string) {
      const s = String(v ?? '');
      this._value = s;
      if (this.tagName === 'SELECT') {
        for (const o of this.options) {
          o.selected = o._value === s;
        }
      }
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
    get classList() {
      const self = this;
      return {
        add(...n: string[]) {
          n.forEach((x) => self._classes.add(x));
        },
        remove(...n: string[]) {
          n.forEach((x) => self._classes.delete(x));
        },
        contains(x: string) {
          return self._classes.has(x);
        },
      };
    }
    get className() {
      return Array.from(this._classes).join(' ');
    }
    set className(v: string) {
      this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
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
    get offsetWidth() {
      return this.clientWidth;
    }
    get offsetHeight() {
      return this.clientHeight;
    }
    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() {}
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
    }
    getElementsByClassName() {
      return [];
    }
    getElementsByTagName() {
      return [];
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
    setItem: (k: string, v: string) => {
      storage.set(k, String(v));
    },
    removeItem: (k: string) => {
      storage.delete(k);
    },
    clear: () => {
      storage.clear();
    },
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
      addListener() {},
      removeListener() {},
    }),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({
      direction: 'rtl',
      display: 'block',
      width: '1000px',
      height: '700px',
      boxSizing: 'border-box',
      paddingLeft: '0px',
      paddingRight: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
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
// 1. ربط أوضاع التحليل والتحويل إلى نموذج العرض (Adapter & Context Mapping)
// ============================================================================

test('1.1 صحة ربط أوضاع الرادار (verse_endings / continuous) بأوضاع المحرك الصوتي', () => {
  assert.deepEqual(mapRadarPauseModeToPhoneticContext('verse_endings'), {
    pauseMode: 'waqf',
    startMode: 'ibtida',
  });
  assert.deepEqual(mapRadarPauseModeToPhoneticContext('continuous'), {
    pauseMode: 'wasl',
    startMode: 'ibtida',
  });
});

test('1.2 تحويل نتيجة صحيحة من سورة الفاتحة إلى نموذج العرض وتطبيق السياق على كامل السورة', () => {
  const fatihahAyahs = getSurahAyahs(1);
  const waqfRaw = analyzeSurahPhoneticUnits(fatihahAyahs, 1, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    excludeMuqattaat: true,
  });
  const waqfView = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const waslView = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });

  assert.equal(waqfView.isSupported, true);
  assert.equal(waqfView.surahNumber, 1);
  assert.equal(waqfView.appliedContext.radarPauseMode, 'verse_endings');
  assert.equal(waqfView.appliedContext.pauseMode, 'waqf');
  assert.equal(waqfView.appliedContext.startMode, 'ibtida');
  assert.equal(waqfView.methodologyNotice, PHONETIC_UNITS_METHODOLOGY_NOTICE);
  assert.equal(waqfView.totalWordsProcessed, waqfRaw.totalWordsProcessed);
  assert.equal(waqfView.totalUnitsEmitted, waqfRaw.summary.totalUnitsEmitted);
  assert.deepEqual(waqfView.byKind, waqfRaw.summary.byKind);
  assert.equal(waqfView.unresolved.adapterFallbackCount, 0);

  // التحقق من تطابق مجموع byKind مع إجمالي الوحدات المصدرة
  const byKindSum =
    waqfView.byKind.consonant +
    waqfView.byKind.long_vowel +
    waqfView.byKind.short_vowel +
    waqfView.byKind.leen +
    waqfView.byKind.hamzat_wasl_realized +
    waqfView.byKind.hamzat_wasl_dropped +
    waqfView.byKind.silent +
    waqfView.byKind.unresolved +
    waqfView.byKind.excluded;
  assert.equal(byKindSum, waqfView.totalUnitsEmitted);

  // في سورة الفاتحة: وضع الوصل يختلف عن وضع الوقف في عدد الحركات الساقطة / همزات الوصل / المدود
  assert.equal(waslView.appliedContext.pauseMode, 'wasl');
  assert.equal(waslView.appliedContext.startMode, 'ibtida');
  assert.notEqual(
    waslView.byKind.short_vowel,
    waqfView.byKind.short_vowel,
    'تحليل السورة المتصل في وضع الوصل يجب أن يحافظ على حركات أواخر الآيات بخلاف وضع الوقف'
  );
  assert.ok(waslView.hamzatWasl.dropped > waqfView.hamzatWasl.dropped);
});

// ============================================================================
// 2. التزامات عقد القسم 16 من METHODOLOGY.md في طبقة التحويل
// ============================================================================

test('2.1 عدم دمج همزة الوصل مع همزة القطع (consonantCounts["ء"])', () => {
  const fatihahAyahs = getSurahAyahs(1);
  const raw = analyzeSurahPhoneticUnits(fatihahAyahs, 1, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    excludeMuqattaat: true,
  });
  const view = mapPhoneticAnalysisToRadarViewModel(raw, 'verse_endings');

  assert.ok(view.hamzatWasl.realized > 0, 'يجب وجود همزة وصل محققة في رؤوس آيات الفاتحة');
  assert.ok(view.hamzatWasl.dropped > 0, 'يجب وجود همزة وصل ساقطة في درج الفاتحة');
  assert.equal(
    view.consonants.hamzaStandaloneAndChairCount,
    raw.summary.consonantCounts['ء'] || 0,
    'عداد همزة القطع يجب أن يساوي consonantCounts["ء"] فقط دون إضافة hamzat_wasl_realized'
  );
  assert.notEqual(
    view.consonants.hamzaStandaloneAndChairCount,
    (raw.summary.consonantCounts['ء'] || 0) + view.hamzatWasl.realized
  );
});

test('2.2 عدم اعتبار ghunnahSource !== "none" وحده دليلاً على غنة محققة + فصل الخيشوم المحقق عن المعلّق والذاتي عن السياقي', () => {
  const syntheticUnits: PhoneticUnit[] = [
    // 1. نون متحركة: غنة ذاتية (inherent)
    makeMockUnit({
      id: 'u1',
      kind: 'consonant',
      phoneme: 'ن',
      isRealized: true,
      nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_inherent' },
    }),
    // 2. نون مشددة: وحدتان متتاليتان مرتبطتان بمجموعة تشديد واحدة -> حدث غنة سياقية واحدة لا حدثين
    makeMockUnit({
      id: 'u2a',
      kind: 'consonant',
      phoneme: 'ن',
      origin: 'geminated_consonant',
      isRealized: true,
      geminationGroupId: 'gem-noon-1',
      geminationRole: 'first_sakin',
      nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_mushaddadah' },
    }),
    makeMockUnit({
      id: 'u2b',
      kind: 'consonant',
      phoneme: 'ن',
      origin: 'geminated_consonant',
      isRealized: true,
      geminationGroupId: 'gem-noon-1',
      geminationRole: 'second_mutaharrik',
      nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_mushaddadah' },
    }),
    // 3. وحدة صامتة (إدغام تام بغنة) تحمل ghunnahSource !== 'none' لكنها غير محققة و hasKhayshoomOverlap: false
    makeMockUnit({
      id: 'u3',
      kind: 'silent',
      phoneme: null,
      orthographicBase: 'ن',
      origin: 'total_idgham_into_next_shaddah',
      isRealized: false,
      nasalOverlay: {
        hasKhayshoomOverlap: false,
        ghunnahSource: 'noon_sakinah_idgham_ghunnah',
      },
    }),
    // 4. سياق خيشومي معلّق (إخفاء حقيقي غير محسوم)
    makeMockUnit({
      id: 'u4',
      kind: 'unresolved',
      phoneme: null,
      orthographicBase: 'ن',
      origin: 'noon_ikhfa',
      isRealized: false,
      reason: 'الإخفاء الحقيقي موضع خلاف تفصيلي في تمثيله المفرد فيهذه الطبقة',
      nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_ikhfa' },
    }),
  ];

  const vm = mapPhoneticAnalysisToRadarViewModel(
    makeMinimalAnalysisResult(syntheticUnits),
    'continuous'
  );

  assert.equal(vm.nasalKhayshoom.realizedUnitsCount, 3, 'u1 + u2a + u2b');
  assert.equal(vm.nasalKhayshoom.realizedEventsCount, 2, 'حدث ذاتي + حدث تشديد واحد');
  assert.equal(vm.nasalKhayshoom.inherentEventsCount, 1, 'النون المتحركة فقط');
  assert.equal(vm.nasalKhayshoom.contextualRealizedEventsCount, 1, 'النون المشددة فقط');
  assert.equal(vm.nasalKhayshoom.pendingContextualCount, 1, 'الإخفاء المعلّق منفصل تماماً');
  assert.equal(
    vm.nasalKhayshoom.silentTotalIdghamWithGhunnahCount,
    1,
    'الوحدة الصامتة ذات ghunnahSource لا تُحسب ضمن الغنة المحققة'
  );

  // تحقق حقيقي على سورة الناس (غنة مشددة متكررة) وسورة الفلق (سياق معلّق مثل إخفاء النون/التنوين)
  const nasView = buildPhoneticUnitsRadarViewModel(getSurahAyahs(114), 114, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.ok(nasView.nasalKhayshoom.contextualRealizedEventsCount > 0);
  assert.ok(nasView.nasalKhayshoom.inherentEventsCount > 0);
  assert.equal(
    nasView.nasalKhayshoom.inherentEventsCount +
      nasView.nasalKhayshoom.contextualRealizedEventsCount,
    nasView.nasalKhayshoom.realizedEventsCount
  );
});

test('2.3 عدم مضاعفة الصوامت الأصلية بسبب تفكيك الحرف المشدد', () => {
  const syntheticUnits: PhoneticUnit[] = [
    makeMockUnit({
      id: 'c1',
      kind: 'consonant',
      phoneme: 'ر',
      origin: 'geminated_consonant',
      geminationGroupId: 'gem-r-1',
      geminationRole: 'first_sakin',
    }),
    makeMockUnit({
      id: 'c2',
      kind: 'consonant',
      phoneme: 'ر',
      origin: 'geminated_consonant',
      geminationGroupId: 'gem-r-1',
      geminationRole: 'second_mutaharrik',
    }),
    makeMockUnit({
      id: 'c3',
      kind: 'consonant',
      phoneme: 'ح',
      origin: 'base_consonant',
      geminationRole: 'none',
    }),
  ];

  const vm = mapPhoneticAnalysisToRadarViewModel(
    makeMinimalAnalysisResult(syntheticUnits),
    'verse_endings'
  );
  assert.equal(vm.consonants.phoneticUnitsCount, 3, 'وحدات الصوامت الصوتية = 3');
  assert.equal(vm.consonants.sourceLettersCount, 2, 'الأصول الحرفية الصامتة = 2 فقط (ر + ح)');
  assert.equal(vm.consonants.geminatedSourceLettersCount, 1);

  // التحقق على سورة الإخلاص الحقيقية
  const ikhlasView = buildPhoneticUnitsRadarViewModel(getSurahAyahs(112), 112, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.ok(ikhlasView.consonants.geminatedSourceLettersCount > 0);
  assert.equal(
    ikhlasView.consonants.phoneticUnitsCount - ikhlasView.consonants.sourceLettersCount,
    ikhlasView.consonants.geminatedSourceLettersCount
  );
});

test('2.4 الحفاظ على الوحدات غير المحسومة وأسبابها وعزل أي وحدة شاذة دون إسقاط صامت', () => {
  // 1) نص حقيقي من سورة الإخلاص في وضع الوصل يحتوي على تنوين إدغام ناقص أو إخفاء
  const ikhlasWasl = buildPhoneticUnitsRadarViewModel(getSurahAyahs(112), 112, {
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(ikhlasWasl.unresolved.totalCount > 0);
  assert.ok(ikhlasWasl.unresolved.breakdown.length > 0);
  for (const item of ikhlasWasl.unresolved.breakdown) {
    assert.ok(item.origin.length > 0);
    assert.ok(item.reason.length > 0);
    assert.ok(item.count > 0);
    assert.ok(item.samples.length > 0);
  }

  // 2) وحدة مخالفة للعقد (مثلاً: consonant مع phoneme: null، أو kind غير معروف) -> تُحوّل إلى unresolved ولا تُسقط بصمت
  const unsafeUnits: PhoneticUnit[] = [
    makeMockUnit({
      id: 'bad-consonant',
      kind: 'consonant',
      phoneme: null,
      isRealized: true,
      rawSegment: '؟',
    }),
    makeMockUnit({
      id: 'bad-kind',
      kind: 'unknown_kind' as any,
      phoneme: null,
      isRealized: false,
      rawSegment: 'X',
    }),
  ];
  const fallbackView = mapPhoneticAnalysisToRadarViewModel(
    makeMinimalAnalysisResult(unsafeUnits),
    'verse_endings'
  );
  assert.equal(fallbackView.unresolved.adapterFallbackCount, 2);
  assert.equal(fallbackView.unresolved.totalCount, 2);
  assert.equal(fallbackView.byKind.unresolved, 2);
  assert.equal(fallbackView.byKind.consonant, 0);
  assert.equal(fallbackView.unresolved.breakdown.length, 2);
});

test('2.5 رفض تشغيل التجربة على ورش والرواية غير المحددة وأي رواية غير حفص', () => {
  const fatihahAyahs = getSurahAyahs(1);
  for (const riwayah of ['warsh', 'madani', 'unspecified', '', 'qalun'] as const) {
    const view = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
      riwayah,
      radarPauseMode: 'verse_endings',
    });
    assert.equal(view.isSupported, false, `يجب رفض الرواية: ${riwayah}`);
    assert.ok(view.unsupportedReason && view.unsupportedReason.includes('حفص'));
    assert.equal(view.totalUnitsEmitted, 0);
    assert.equal(view.realizedUnitsCount, 0);
    assert.equal(view.consonants.sourceLettersCount, 0);
    assert.equal(view.nasalKhayshoom.realizedEventsCount, 0);
  }
});

// ============================================================================
// 3. العزل الإلزامي وعدم تغيير المحركات القائمة
// ============================================================================

test('3.1 عدم تغيير مخرجات analyzeSurahTajweed أو التبويب الأول أو مصفوفة التشابه', () => {
  clearTajweedAnalysisCache();
  const fatihahAyahs = getSurahAyahs(1);
  const ikhlasAyahs = getSurahAyahs(112);

  const tajweedBefore = analyzeSurahTajweed(fatihahAyahs, 1, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs',
  });
  const statsBefore = calculatePhoneticStats(HAFS_SURAHS[0].letters.plainCounts);
  const pairSimBefore = calculatePhoneticSimilarity(HAFS_SURAHS[0], HAFS_SURAHS[111]);
  const matrixBefore = computeSimilarityMatrix('phonetics', HAFS_SURAHS);

  // تشغيل طبقة التحويل عدة مرات في الوضعين
  const vm1 = buildPhoneticUnitsRadarViewModel(fatihahAyahs, 1, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const vm2 = buildPhoneticUnitsRadarViewModel(ikhlasAyahs, 112, {
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(vm1.isSupported && vm2.isSupported);

  clearTajweedAnalysisCache();
  const tajweedAfter = analyzeSurahTajweed(fatihahAyahs, 1, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs',
  });
  const statsAfter = calculatePhoneticStats(HAFS_SURAHS[0].letters.plainCounts);
  const pairSimAfter = calculatePhoneticSimilarity(HAFS_SURAHS[0], HAFS_SURAHS[111]);
  const matrixAfter = computeSimilarityMatrix('phonetics', HAFS_SURAHS);

  assert.deepEqual(tajweedAfter, tajweedBefore);
  assert.deepEqual(statsAfter, statsBefore);
  assert.deepEqual(pairSimAfter, pairSimBefore);
  assert.deepEqual(matrixAfter, matrixBefore);
});

// ============================================================================
// 4. اختبار الأداء والاستقرار على سورة البقرة (286 آية)
// ============================================================================

test('4.1 اختبار سورة البقرة (286 آية) في وضعي الوقف والوصل والتحقق من الثوابت والأداء', () => {
  const baqarahAyahs = getSurahAyahs(2);
  assert.equal(baqarahAyahs.length, 286);

  const t0 = performance.now();
  const waqfView = buildPhoneticUnitsRadarViewModel(baqarahAyahs, 2, {
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const t1 = performance.now();
  const waslView = buildPhoneticUnitsRadarViewModel(baqarahAyahs, 2, {
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  const t2 = performance.now();

  const waqfMs = t1 - t0;
  const waslMs = t2 - t1;

  assert.equal(waqfView.isSupported, true);
  assert.equal(waslView.isSupported, true);
  assert.ok(waqfView.totalWordsProcessed > 6000);
  assert.equal(waqfView.excluded.totalCount, 1, 'المقطعة في أول البقرة (الٓمٓ) وحدة مستثناة واحدة');
  assert.equal(waqfView.excluded.breakdown[0]?.origin, 'muqattaat_opening');
  assert.equal(waqfView.unresolved.adapterFallbackCount, 0);
  assert.equal(waslView.unresolved.adapterFallbackCount, 0);
  assert.ok(waqfView.unresolved.breakdown.length > 0);
  assert.ok(waqfMs < 5000, `Waqf Baqarah run took too long: ${waqfMs.toFixed(1)}ms`);
  assert.ok(waslMs < 5000, `Wasl Baqarah run took too long: ${waslMs.toFixed(1)}ms`);

  const sumByKindWaqf = Object.values(waqfView.byKind).reduce((a, b) => a + b, 0);
  const sumByKindWasl = Object.values(waslView.byKind).reduce((a, b) => a + b, 0);
  assert.equal(sumByKindWaqf, waqfView.totalUnitsEmitted);
  assert.equal(sumByKindWasl, waslView.totalUnitsEmitted);
});

// ============================================================================
// 5. اختبار واجهة PhoneticRadarAnalysis: التبويبات، التبديل، عدم بقاء بيانات قديمة، ورش
// ============================================================================

test('5.1 مختبر الوحدات الصوتية في الواجهة: معزول في تبويب مستقل ثالث، يتحدث فورياً عند تبديل السورة والوضع، ويُرفض في ورش', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);
  let corpusApi!: ReturnType<typeof useQuranCorpus>;

  const Harness: React.FC<{ surahNum: number }> = ({ surahNum }) => {
    corpusApi = useQuranCorpus();
    const isMadani = corpusApi.activeMushaf === 'madani';
    return React.createElement(PhoneticRadarAnalysis, {
      surahs: isMadani ? WARSH_SURAHS : HAFS_SURAHS,
      letterStats: isMadani ? WARSH_LETTER_STATS : HAFS_LETTER_STATS,
      selectedSurahNumber: surahNum,
      riwayah: isMadani ? 'warsh' : 'hafs',
    });
  };

  const renderWithSurah = async (surahNum: number) => {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(Harness, { surahNum })
              )
            )
          )
        );
      });
    });
  };

  try {
    await renderWithSurah(1);

    // 1) في التبويب الأول traits: لا يظهر مختبر الوحدات الصوتية ولا البطاقة القديمة
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-explorer')
        .length,
      0
    );
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-diagnostic-card')
        .length,
      0
    );

    // التأكد من وجود التبويبات الثلاثة المستقلة
    const unitsTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الوحدات الصوتية'
    )[0];
    const tajweedTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('مختبر الأحداث التجويدية السياقية')
    )[0];
    assert.ok(unitsTabBtn, 'يجب وجود التبويب المستقل الوحدات الصوتية');
    assert.ok(tajweedTabBtn, 'يجب وجود تبويب مختبر الأحداث التجويدية السياقية');

    // 1b) في تبويب التجويد: لا يتكرر عرض الوحدات الصوتية
    await act(async () => {
      dom.click(tajweedTabBtn);
    });
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-explorer')
        .length,
      0
    );
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-diagnostic-card')
        .length,
      0
    );

    // 2) الانتقال لتبويب الوحدات الصوتية: يظهر المختبر + التنبيه الثابت + أرقام الفاتحة في وضع waqf
    await act(async () => {
      dom.click(unitsTabBtn);
    });

    const getExplorer = () =>
      dom.findAll(
        container,
        (el) => el.getAttribute('data-testid') === 'phonetic-units-explorer'
      )[0];

    const fatihahWaqfVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(1), 1, {
      riwayah: 'hafs',
      radarPauseMode: 'verse_endings',
    });
    const fatihahWaslVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(1), 1, {
      riwayah: 'hafs',
      radarPauseMode: 'continuous',
    });
    const ikhlasWaqfVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(112), 112, {
      riwayah: 'hafs',
      radarPauseMode: 'verse_endings',
    });

    const explorer1 = getExplorer();
    assert.ok(explorer1, 'يجب ظهور مختبر الوحدات الصوتية في التبويب المستقل');
    assert.ok(explorer1.textContent.includes('مختبر الوحدات الصوتية النصية'));
    assert.ok(explorer1.textContent.includes(PHONETIC_UNITS_METHODOLOGY_NOTICE));
    assert.ok(explorer1.textContent.includes('وضع القراءة: الوقف على رؤوس الآي'));
    assert.ok(explorer1.textContent.includes(`${fatihahWaqfVm.totalUnitsEmitted.toLocaleString()} وحدة`));
    assert.equal(explorer1.textContent.includes('زمن الغنة'), false);
    assert.equal(explorer1.textContent.includes('جودة النطق'), false);

    // 3) تبديل وضع القراءة إلى الوصل: تختفي أرقام الوقف القديمة وتظهر أرقام الوصل فوراً
    const continuousBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('الوصل التام')
    )[0];
    assert.ok(continuousBtn);
    await act(async () => {
      dom.click(continuousBtn);
    });

    const explorer1Wasl = getExplorer();
    assert.ok(explorer1Wasl.textContent.includes('وضع القراءة: الوصل التام'));
    assert.equal(
      explorer1Wasl.textContent.includes('وضع القراءة: الوقف على رؤوس الآي'),
      false,
      'لا يجوز بقاء سياق الوقف القديم ظاهراً بعد الانتقال إلى الوصل'
    );
    assert.ok(
      explorer1Wasl.textContent.includes(
        `${fatihahWaslVm.hamzatWasl.realized.toLocaleString()} / ${fatihahWaslVm.hamzatWasl.dropped.toLocaleString()}`
      )
    );
    assert.equal(
      explorer1Wasl.textContent.includes(
        `${fatihahWaqfVm.hamzatWasl.realized.toLocaleString()} / ${fatihahWaqfVm.hamzatWasl.dropped.toLocaleString()}`
      ),
      false
    );

    // العودة إلى الوقف ثم تبديل السورة إلى الإخلاص (112)
    const waqfBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('الوقف على رؤوس الآي')
    )[0];
    await act(async () => {
      dom.click(waqfBtn);
    });
    await renderWithSurah(112);

    const explorerIkhlas = getExplorer();
    assert.ok(
      explorerIkhlas.textContent.includes(`${ikhlasWaqfVm.totalUnitsEmitted.toLocaleString()} وحدة`)
    );
    assert.equal(
      explorerIkhlas.textContent.includes(`${fatihahWaqfVm.totalUnitsEmitted.toLocaleString()} وحدة`),
      false,
      'لا يجوز بقاء بيانات الفاتحة القديمة بعد الانتقال إلى الإخلاص'
    );

    // 4) التبديل إلى ورش (madani): اختفاء أي أرقام وظهور رسالة حفص فقط
    await act(async () => {
      corpusApi.setActiveMushaf('madani');
    });
    const unsupportedNotice = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-unsupported-notice'
    );
    assert.equal(unsupportedNotice.length, 1);
    assert.ok(unsupportedNotice[0].textContent.includes('حفص'));
    assert.ok(unsupportedNotice[0].textContent.includes('ورش'));
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-summary').length,
      0
    );

    // 5) العودة إلى حفص (kufi): استئناف العرض طبيعياً
    await act(async () => {
      corpusApi.setActiveMushaf('kufi');
    });
    assert.equal(
      dom.findAll(
        container,
        (el) => el.getAttribute('data-testid') === 'phonetic-units-unsupported-notice'
      ).length,
      0
    );
    assert.ok(
      getExplorer().textContent.includes(`${ikhlasWaqfVm.totalUnitsEmitted.toLocaleString()} وحدة`)
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

// ============================================================================
// 6. اختبارات المرحلة 2C-7: حفظ حالة الباحث عبر التبويبات والتنقل + التحديث السياقي
// ============================================================================

function getReactPropsFromMock(el: any): Record<string, any> | null {
  if (!el) return null;
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? el[key] : null;
}

async function triggerSelectChange(selectEl: any, nextVal: string | number) {
  await act(async () => {
    selectEl.value = String(nextVal);
    const props = getReactPropsFromMock(selectEl);
    props?.onChange?.({ target: selectEl, currentTarget: selectEl });
  });
}

async function triggerInputChange(inputEl: any, nextVal: string) {
  await act(async () => {
    inputEl.value = nextVal;
    const props = getReactPropsFromMock(inputEl);
    props?.onChange?.({ target: inputEl, currentTarget: inputEl });
  });
}

test('6.1 السيناريو 1: الحفاظ على السورة والمرشحات والبحث والصفحة والوحدة المحددة عند التبديل بين التبويبات الفرعية', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  const Harness: React.FC = () =>
    React.createElement(PhoneticRadarAnalysis, {
      surahs: HAFS_SURAHS,
      letterStats: HAFS_LETTER_STATS,
      riwayah: 'hafs',
    });

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(Harness)
              )
            )
          )
        );
      });
    });

    // اختيار سورة الإخلاص (112)
    const surahSelect = dom.findAll(container, (el) => el.tagName === 'SELECT')[0];
    assert.ok(surahSelect);
    await triggerSelectChange(surahSelect, 112);

    // الانتقال إلى تبويب الوحدات الصوتية
    const unitsTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الوحدات الصوتية'
    )[0];
    await act(async () => {
      dom.click(unitsTabBtn);
    });

    // تفعيل مرشح صامت + الانتقال للصفحة 2 + التحقق من بقائها، ثم كتابة عبارة بحث واختيار وحدة من الجدول
    const consonantBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'kind-filter-consonant'
    )[0];
    await act(async () => {
      dom.click(consonantBtn);
    });

    const nextPageBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-next-page'
    )[0];
    await act(async () => {
      dom.click(nextPageBtn);
    });
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-pagination-info')[0]
        .textContent.includes('صفحة 2 من')
    );

    // التبديل للتجويد والعودة للتحقق من بقاء الصفحة 2
    const tajweedTabBtnEarly = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('مختبر الأحداث التجويدية السياقية')
    )[0];
    await act(async () => {
      dom.click(tajweedTabBtnEarly);
    });
    await act(async () => {
      dom.click(unitsTabBtn);
    });
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-pagination-info')[0]
        .textContent.includes('صفحة 2 من'),
      'يجب الحفاظ على رقم الصفحة 2 عند التبديل بين التبويبات'
    );

    const searchInput = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-search-input'
    )[0];
    await triggerInputChange(searchInput, 'أحد');

    const filteredRows = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid')?.startsWith('phonetic-unit-row-') ?? false
    );
    assert.ok(filteredRows.length >= 2, 'يجب وجود وحدات صامتة مطابقة لكلمة أحد في الإخلاص');

    // اختيار الصف الثاني لتمييزه عن الافتراضي
    await act(async () => {
      dom.click(filteredRows[1]);
    });
    const selectedTestIdBefore = filteredRows[1].getAttribute('data-testid');
    const filteredCountBefore = dom
      .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
      .textContent.trim();
    const detailsBefore = dom
      .findAll(container, (el) => el.getAttribute('data-testid') === 'selected-unit-details')[0]
      .textContent.trim();

    // الانتقال إلى تبويب التجويد ثم تبويب الصفات: المستكشف يبقى مركباً لكن مخفياً بـ display: none
    const tajweedTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('مختبر الأحداث التجويدية السياقية')
    )[0];
    await act(async () => {
      dom.click(tajweedTabBtn);
    });

    const explorerWrapperHidden = dom.findAll(
      container,
      (el) =>
        el.tagName === 'DIV' &&
        el.childNodes.some(
          (c: any) => typeof c.getAttribute === 'function' && c.getAttribute('data-testid') === 'phonetic-units-explorer'
        )
    )[0];
    assert.ok(explorerWrapperHidden);
    assert.equal(explorerWrapperHidden.style.display, 'none');

    // العودة إلى تبويب الوحدات الصوتية
    await act(async () => {
      dom.click(unitsTabBtn);
    });
    assert.equal(explorerWrapperHidden.style.display, 'block');
    assert.equal(surahSelect.value, '112');
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-search-input')[0].value,
      'أحد'
    );
    assert.equal(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
        .textContent.trim(),
      filteredCountBefore
    );
    assert.equal(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'selected-unit-details')[0]
        .textContent.trim(),
      detailsBefore
    );
    const activeRowAfter = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === selectedTestIdBefore
    )[0];
    assert.ok(activeRowAfter);
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('6.2 السيناريو 2 و3: الحفاظ على حالة المختبر والمستكشف عند مغادرة المختبر (القارئ / أداة أخرى) ثم العودة', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);
  const readerCalls: Array<{ s: number; v?: number }> = [];

  let setOuterView!: (view: LettersViewMode) => void;

  const Harness: React.FC = () => {
    const [view, setView] = React.useState<LettersViewMode>('phonetics');
    setOuterView = setView;
    return React.createElement(LettersLab, {
      surahs: HAFS_SURAHS,
      letterStats: HAFS_LETTER_STATS,
      view,
      onSelectSurah: () => {},
      onOpenInReader: (s: number, v?: number) => {
        readerCalls.push({ s, v });
      },
    });
  };

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(Harness)
              )
            )
          )
        );
      });
    });

    // اختيار سورة البقرة (2)
    const surahSelect = dom.findAll(container, (el) => el.tagName === 'SELECT')[0];
    await triggerSelectChange(surahSelect, 2);

    // الانتقال إلى تبويب الوحدات الصوتية
    const unitsTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الوحدات الصوتية'
    )[0];
    await act(async () => {
      dom.click(unitsTabBtn);
    });

    // اختيار الآية 255 + مرشح صامت + بحث عن "الله"
    const verseSelect = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'filter-verse'
    )[0];
    await triggerSelectChange(verseSelect, '255');

    const consonantBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'kind-filter-consonant'
    )[0];
    await act(async () => {
      dom.click(consonantBtn);
    });

    const searchInput = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-search-input'
    )[0];
    await triggerInputChange(searchInput, 'الله');

    const rowsBefore = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid')?.startsWith('phonetic-unit-row-') ?? false
    );
    assert.ok(rowsBefore.length >= 2, 'يجب وجود عدة وحدات صامتة مطابقة في آية الكرسي');
    await act(async () => {
      dom.click(rowsBefore[1]);
    });

    const filteredCountBefore = dom
      .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
      .textContent.trim();
    const detailsBefore = dom
      .findAll(container, (el) => el.getAttribute('data-testid') === 'selected-unit-details')[0]
      .textContent.trim();

    // فتح الآية في القارئ
    const openReaderBtn = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'phonetic-units-open-reader'
    )[0];
    await act(async () => {
      dom.click(openReaderBtn);
    });
    assert.deepEqual(readerCalls, [{ s: 2, v: 255 }]);

    // محاكاة الانتقال إلى عرض فرعي آخر داخل LettersLab (أو إخفاء المختبر عند زيارة القارئ/أداة أخرى) ثم العودة
    await act(async () => {
      setOuterView('heatmap');
    });
    await act(async () => {
      setOuterView('phonetics');
    });

    assert.equal(surahSelect.value, '2');
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'filter-verse')[0].value,
      '255'
    );
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-search-input')[0].value,
      'الله'
    );
    assert.equal(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
        .textContent.trim(),
      filteredCountBefore
    );
    assert.equal(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'selected-unit-details')[0]
        .textContent.trim(),
      detailsBefore
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('6.3 السيناريو 4: التغيير المقصود للسورة أو وضع الوقف والوصل أو الرواية يحدث البيانات فوراً دون نتائج قديمة', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);
  let corpusApi!: ReturnType<typeof useQuranCorpus>;

  const Harness: React.FC = () => {
    corpusApi = useQuranCorpus();
    const isMadani = corpusApi.activeMushaf === 'madani';
    return React.createElement(PhoneticRadarAnalysis, {
      surahs: isMadani ? WARSH_SURAHS : HAFS_SURAHS,
      letterStats: isMadani ? WARSH_LETTER_STATS : HAFS_LETTER_STATS,
      riwayah: isMadani ? 'warsh' : 'hafs',
    });
  };

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(Harness)
              )
            )
          )
        );
      });
    });

    const surahSelect = dom.findAll(container, (el) => el.tagName === 'SELECT')[0];
    await triggerSelectChange(surahSelect, 2);

    const unitsTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الوحدات الصوتية'
    )[0];
    await act(async () => {
      dom.click(unitsTabBtn);
    });

    // تصفية على الآية 255
    const verseSelect = dom.findAll(
      container,
      (el) => el.getAttribute('data-testid') === 'filter-verse'
    )[0];
    await triggerSelectChange(verseSelect, '255');
    assert.equal(verseSelect.value, '255');
    const baqarahAyah255Vm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(2), 2, {
      riwayah: 'hafs',
      radarPauseMode: 'verse_endings',
    });
    const ayah255Count = baqarahAyah255Vm.units.filter((r) => r.position.verseNumber === 255).length;
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
        .textContent.includes(`النتائج المعروضة: ${ayah255Count.toLocaleString()} من`)
    );

    // 1) تبديل وضع الوقف والوصل -> تتحدث النتائج ويعاد ضبط مرشح الآية والوحدة المختارة
    const continuousBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('الوصل التام')
    )[0];
    await act(async () => {
      dom.click(continuousBtn);
    });
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'filter-verse')[0].value,
      'all'
    );
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-reading-context')[0]
        .textContent.includes('الوصل التام')
    );
    const baqarahWaslVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(2), 2, {
      riwayah: 'hafs',
      radarPauseMode: 'continuous',
    });
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-filtered-count')[0]
        .textContent.includes(`النتائج المعروضة: ${baqarahWaslVm.units.length.toLocaleString()} من`)
    );

    // 2) تغيير السورة إلى الإخلاص (112) -> تختفي أرقام البقرة وتظهر أرقام الإخلاص فوراً
    await triggerSelectChange(surahSelect, 112);
    const ikhlasWaslVm = buildPhoneticUnitsRadarViewModel(getSurahAyahs(112), 112, {
      riwayah: 'hafs',
      radarPauseMode: 'continuous',
    });
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-explorer')[0]
        .textContent.includes(`${ikhlasWaslVm.totalUnitsEmitted.toLocaleString()} وحدة`)
    );
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'filter-verse')[0].value,
      'all'
    );

    // 3) التبديل إلى ورش ثم العودة إلى حفص -> اختفاء التحليل في ورش وعودة الإخلاص دقيقة في حفص
    await act(async () => {
      corpusApi.setActiveMushaf('madani');
    });
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-unsupported-notice')
        .length,
      1
    );

    await act(async () => {
      corpusApi.setActiveMushaf('kufi');
    });
    assert.equal(
      dom.findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-unsupported-notice')
        .length,
      0
    );
    assert.ok(
      dom
        .findAll(container, (el) => el.getAttribute('data-testid') === 'phonetic-units-explorer')[0]
        .textContent.includes(`${ikhlasWaslVm.totalUnitsEmitted.toLocaleString()} وحدة`)
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

