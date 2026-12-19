import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import madaniCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import kufiLetterStatsRaw from '../src/data/letterStats_fatihah.json';
import type { LetterStatsData, QuranAyah, QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  BASELINE_STANDARD_PROFILE,
  computeStatisticalProfileHash,
} from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  findMatchingAyahsForWord,
  resolveEffectiveLexicalOptionsForWordRules,
  resolveEffectiveNormLevelForWordRules,
} from '../src/utils/lexicalFilters';
import { analyzeSurahLexiconAdvanced } from '../src/utils/lexicalMetrics';
import { analyzeSurahLexiconWithStandard } from '../src/components/LexicalFilterControlPanel';
import {
  buildSurahsTokenizationMap,
  computeSahabaClustersAnalysis,
  searchCustomWordInClusters,
} from '../src/components/SahabaClusterWordsAnalysis';
import { WordVersesModal } from '../src/components/WordVersesModal';
import { SurahDetailModal } from '../src/components/SurahDetailModal';
import { SurahComparator } from '../src/components/SurahComparator';
import { LexicalRichnessLab } from '../src/components/LexicalRichnessLab';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';

const ROOT = process.cwd();
const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const madaniCorpus = madaniCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];
const kufiLetterStats = kufiLetterStatsRaw as unknown as LetterStatsData;

function makeProfileWithRules(
  overrides: Partial<StatisticalStandardProfile['wordRules']>,
  id = 'batch4d_test_profile'
): StatisticalStandardProfile {
  const base: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id,
    name: 'معيار اختبار 4D',
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      ...overrides,
    },
  };
  return { ...base, hash: computeStatisticalProfileHash(base) };
}

function makeSyntheticAyah(numberInSurah: number, textUthmani: string): QuranAyah {
  return {
    number: numberInSurah,
    numberInSurah,
    textUthmani,
    textSimple: textUthmani,
    juz: 1,
    page: 1,
    manzil: 1,
    ruku: 1,
    hizbQuarter: 1,
  };
}

function installInteractiveDomShim() {
  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLInputElement: (globalThis as any).HTMLInputElement,
    HTMLSelectElement: (globalThis as any).HTMLSelectElement,
    HTMLTextAreaElement: (globalThis as any).HTMLTextAreaElement,
    HTMLIFrameElement: (globalThis as any).HTMLIFrameElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    NodeFilter: (globalThis as any).NodeFilter,
    Event: (globalThis as any).Event,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    localStorage: (globalThis as any).localStorage,
  };

  class MockNode {
    nodeType: number;
    nodeName: string;
    childNodes: MockNode[] = [];
    parentNode: MockNode | null = null;
    ownerDocument: any = null;
    nodeValue: string | null = null;
    listeners = new Map<string, Array<{ fn: Function; capture: boolean }>>();

    constructor(nodeType: number, nodeName: string) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
    }

    appendChild(child: MockNode) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }

    insertBefore(newNode: MockNode, refNode: MockNode | null) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) {
        this.childNodes.push(newNode);
      } else {
        this.childNodes.splice(idx, 0, newNode);
      }
      return newNode;
    }

    removeChild(child: MockNode) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    get firstChild() {
      return this.childNodes[0] || null;
    }

    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length
        ? this.parentNode.childNodes[idx + 1]
        : null;
    }

    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map(c => c.textContent).join('');
    }

    set textContent(val: string) {
      this.childNodes = [];
      if (val !== '' && val !== null && val !== undefined) {
        const textNode = new MockTextNode(String(val));
        textNode.ownerDocument = this.ownerDocument;
        this.appendChild(textNode);
      }
    }

    addEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = this.listeners.get(type) || [];
      list.push({ fn, capture });
      this.listeners.set(type, list);
    }

    removeEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = this.listeners.get(type) || [];
      this.listeners.set(
        type,
        list.filter(entry => !(entry.fn === fn && entry.capture === capture))
      );
    }

    dispatchEvent(event: any) {
      if (!event.target) event.target = this;
      event.preventDefault = event.preventDefault || (() => {});
      event.stopPropagation =
        event.stopPropagation ||
        (() => {
          event._stopped = true;
        });
      const chain: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        chain.push(cur);
        cur = cur.parentNode;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        if (event._stopped) break;
        const listeners = chain[i].listeners.get(event.type) || [];
        for (const l of listeners) {
          if (l.capture) {
            event.currentTarget = chain[i];
            l.fn.call(chain[i], event);
          }
        }
      }
      for (let i = 0; i < chain.length; i++) {
        if (event._stopped) break;
        const listeners = chain[i].listeners.get(event.type) || [];
        for (const l of listeners) {
          if (!l.capture) {
            event.currentTarget = chain[i];
            l.fn.call(chain[i], event);
          }
        }
        if (!event.bubbles) break;
      }
      return true;
    }

    contains(other: MockNode | null): boolean {
      let cur: MockNode | null = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
  }

  class MockTextNode extends MockNode {
    constructor(text: string) {
      super(3, '#text');
      this.nodeValue = text;
    }
  }

  class MockCommentNode extends MockNode {
    constructor(text: string) {
      super(8, '#comment');
      this.nodeValue = text;
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, string> = {};
    value = '';
    checked = false;
    disabled = false;
    type = '';
    tabIndex = 0;
    scrollTop = 0;
    scrollWidth = 100;
    clientWidth = 100;

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get options() {
      const opts: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && n.tagName === 'OPTION') opts.push(n);
        n.childNodes.forEach(walk);
      };
      walk(this);
      return opts;
    }

    get selectedOptions() {
      return this.options.filter(o => o.attributes.has('selected') || o.value === this.value);
    }

    getElementsByClassName(cls: string) {
      const target = cls.trim();
      const res: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && n.classList.contains(target)) res.push(n);
        n.childNodes.forEach(walk);
      };
      this.childNodes.forEach(walk);
      return res;
    }

    getElementsByTagName(tag: string) {
      const upper = tag.toUpperCase();
      const res: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && (upper === '*' || n.tagName === upper)) res.push(n);
        n.childNodes.forEach(walk);
      };
      this.childNodes.forEach(walk);
      return res;
    }

    getComputedTextLength() {
      return (this.textContent || '').length * 8;
    }

    getBBox() {
      return { x: 0, y: 0, width: 40, height: 14 };
    }

    querySelectorAll(selector: string) {
      const parts = selector
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      const res: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement) {
          const match = parts.some(p => {
            if (p.startsWith('#')) return n.id.toUpperCase() === p.slice(1);
            const tag = p.split(':')[0].split('[')[0].trim();
            return tag === '' || n.tagName === tag;
          });
          if (match) res.push(n);
        }
        n.childNodes.forEach(walk);
      };
      this.childNodes.forEach(walk);
      return res;
    }

    querySelector(selector: string) {
      return this.querySelectorAll(selector)[0] || null;
    }

    get id() {
      return this.attributes.get('id') || '';
    }
    set id(v: string) {
      this.attributes.set('id', String(v));
    }

    get className() {
      return this.attributes.get('class') || '';
    }
    set className(v: string) {
      this.attributes.set('class', String(v));
    }

    get classList() {
      const getTokens = () => (this.className ? this.className.split(/\s+/).filter(Boolean) : []);
      return {
        add: (...cls: string[]) => {
          const set = new Set(getTokens());
          cls.forEach(c => set.add(c));
          this.className = Array.from(set).join(' ');
        },
        remove: (...cls: string[]) => {
          const removeSet = new Set(cls);
          this.className = getTokens().filter(c => !removeSet.has(c)).join(' ');
        },
        contains: (c: string) => getTokens().includes(c),
      };
    }

    setAttribute(k: string, v: string) {
      if (k === 'disabled') this.disabled = true;
      if (k === 'checked') this.checked = v !== 'false';
      if (k === 'value') this.value = String(v);
      this.attributes.set(k, String(v));
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    removeAttribute(k: string) {
      if (k === 'disabled') this.disabled = false;
      this.attributes.delete(k);
    }
    focus() {}
    blur() {}
    scrollIntoView() {}
    scrollBy() {}
    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 20, right: 100, width: 100, height: 20 };
    }
  }

  class MockDocument extends MockNode {
    documentElement = new MockElement('html');
    head = new MockElement('head');
    body = new MockElement('body');
    activeElement: MockElement | null = null;
    constructor() {
      super(9, '#document');
      this.ownerDocument = this;
      this.documentElement.ownerDocument = this;
      this.head.ownerDocument = this;
      this.body.ownerDocument = this;
      this.documentElement.appendChild(this.head);
      this.documentElement.appendChild(this.body);
    }
    createElement(tag: string) {
      const el = new MockElement(tag);
      el.ownerDocument = this;
      return el;
    }
    createElementNS(_ns: string, tag: string) {
      return this.createElement(tag);
    }
    createTextNode(text: string) {
      const t = new MockTextNode(text);
      t.ownerDocument = this;
      return t;
    }
    createComment(text: string) {
      const c = new MockCommentNode(text);
      c.ownerDocument = this;
      return c;
    }
    getElementById(id: string): MockElement | null {
      return findElements(this.body, el => el.id === id)[0] || null;
    }
    createRange() {
      return {
        setStart() {},
        setEnd() {},
        getClientRects() {
          return [];
        },
        getBoundingClientRect() {
          return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 };
        },
      };
    }
    createTreeWalker(rootNode: MockNode, whatToShow = -1) {
      const nodes: MockNode[] = [];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (whatToShow === 4) {
            if (ch.nodeType === 3) nodes.push(ch);
          } else {
            nodes.push(ch);
          }
          walk(ch);
        }
      };
      if (rootNode) walk(rootNode);
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return nodes[idx] || null;
        },
      };
    }
  }

  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => storageMap.set(k, String(v)),
    removeItem: (k: string) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  const doc = new MockDocument() as MockDocument & {
    defaultView: any;
    activeElement: MockElement | null;
  };
  const win: any = {
    document: doc,
    localStorage: mockLocalStorage,
    innerWidth: 1280,
    innerHeight: 900,
    location: { search: '' },
    HTMLIFrameElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    addEventListener: (t: string, fn: Function, opts?: any) => doc.addEventListener(t, fn, opts),
    removeEventListener: (t: string, fn: Function, opts?: any) => doc.removeEventListener(t, fn, opts),
    dispatchEvent: (e: any) => doc.dispatchEvent(e),
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    getComputedStyle: () => ({
      direction: 'rtl',
      getPropertyValue: () => '',
    }),
    requestAnimationFrame: (cb: Function) => {
      cb(0);
      return 1;
    },
    cancelAnimationFrame: () => {},
  };
  doc.defaultView = win;

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (MockNode as any).TEXT_NODE = 3;
  (MockNode as any).ELEMENT_NODE = 1;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_ALL: -1, SHOW_TEXT: 4, SHOW_ELEMENT: 1 };
  (globalThis as any).Element = MockElement;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Event = class MockEvent {
    type: string;
    bubbles: boolean;
    constructor(type: string, opts?: { bubbles?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(opts?.bubbles);
    }
  };
  (globalThis as any).getComputedStyle = win.getComputedStyle;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).requestAnimationFrame = win.requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = win.cancelAnimationFrame;

  function findElements(root: MockNode, pred: (el: MockElement) => boolean): MockElement[] {
    const res: MockElement[] = [];
    const visit = (n: MockNode) => {
      if (n instanceof MockElement) {
        if (pred(n)) res.push(n);
      }
      n.childNodes.forEach(visit);
    };
    visit(root);
    return res;
  }

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true });
    });
  }

  const cleanup = () => {
    Object.assign(globalThis, saved);
  };

  return { document: doc, findElements, clickElement, cleanup };
}

describe('Phase 2C Batch 4D — Unified WordVersesModal & findMatchingAyahsForWord', () => {
  test('1. Respects normalizeAlifsInLexical: false (and normalizeAlef: false) strictly on both query & ayahs', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'أُذُنٌ خَيْرٍ'),
      makeSyntheticAyah(2, 'إِذْنِ رَبِّهِمْ'),
      makeSyntheticAyah(3, 'ٱلْحَمْدُ لِلَّهِ'),
      makeSyntheticAyah(4, 'الحمد لله'),
    ];
    const profileNoAlifs = makeProfileWithRules({ normalizeAlifsInLexical: false }, 'no_alifs');
    const optsNoAlifs: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false };

    const udhnRes = findMatchingAyahsForWord(
      ayahs,
      'أذن',
      optsNoAlifs,
      undefined,
      'L3',
      undefined,
      profileNoAlifs
    );
    assert.deepStrictEqual(udhnRes.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    const idhnRes = findMatchingAyahsForWord(
      ayahs,
      'إذن',
      optsNoAlifs,
      undefined,
      'L3',
      undefined,
      profileNoAlifs
    );
    assert.deepStrictEqual(idhnRes.matchingAyahs.map(m => m.ayah.numberInSurah), [2]);

    const bareRes = findMatchingAyahsForWord(
      ayahs,
      'اذن',
      optsNoAlifs,
      undefined,
      'L3',
      undefined,
      profileNoAlifs
    );
    assert.strictEqual(bareRes.totalOccurrences, 0, 'Bare اذن must not match أذن or إذن when alef folding is disabled');

    // Wasla (ٱ) vs plain Alef (ا) stays distinct when normalizeAlifsInLexical: false
    const waslaRes = findMatchingAyahsForWord(
      ayahs,
      'ٱلحمد',
      optsNoAlifs,
      undefined,
      'L3',
      undefined,
      profileNoAlifs
    );
    assert.deepStrictEqual(waslaRes.matchingAyahs.map(m => m.ayah.numberInSurah), [3]);

    const plainAlefRes = findMatchingAyahsForWord(
      ayahs,
      'الحمد',
      optsNoAlifs,
      undefined,
      'L3',
      undefined,
      profileNoAlifs
    );
    assert.deepStrictEqual(plainAlefRes.matchingAyahs.map(m => m.ayah.numberInSurah), [4]);
  });

  test('2. Respects stripDiacriticsInLexical: false without stripping tashkeel from query or candidates', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'ٱلْحَمْدُ لِلَّهِ'),
      makeSyntheticAyah(2, 'لَهُ ٱلْحَمْدِ'),
      makeSyntheticAyah(3, 'مَٰلِكِ يَوْمِ ٱلدِّينِ'),
    ];
    const profileKeepDiacritics = makeProfileWithRules(
      { stripDiacriticsInLexical: false, normalizeAlifsInLexical: true },
      'keep_diacritics'
    );

    const dammaRes = findMatchingAyahsForWord(
      ayahs,
      'الْحَمْدُ',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileKeepDiacritics
    );
    assert.deepStrictEqual(dammaRes.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    const kasraRes = findMatchingAyahsForWord(
      ayahs,
      'الْحَمْدِ',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileKeepDiacritics
    );
    assert.deepStrictEqual(kasraRes.matchingAyahs.map(m => m.ayah.numberInSurah), [2]);

    const unvocalizedRes = findMatchingAyahsForWord(
      ayahs,
      'الحمد',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileKeepDiacritics
    );
    assert.strictEqual(
      unvocalizedRes.totalOccurrences,
      0,
      'Unvocalized الحمد must NOT match vocalized الْحَمْدُ when stripDiacriticsInLexical is false'
    );
  });

  test('3. Respects normalizeYaa: false (no forced ى/ي collapse in L3 or L5)', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'عَلَىٰ هُدًى'),
      makeSyntheticAyah(2, 'عَلِيٌّ حَكِيمٌ'),
      makeSyntheticAyah(3, 'هُدِىَ إِلَيْهِ'),
      makeSyntheticAyah(4, 'هَدْيِ ٱلْمُتَّقِينَ'),
    ];
    const optsNoYaa: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: false };
    const optsWithYaa: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: true };

    const hudaNoYaa = findMatchingAyahsForWord(ayahs, 'هدى', optsNoYaa, undefined, 'L3');
    assert.deepStrictEqual(hudaNoYaa.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 3]);
    assert.ok(!hudaNoYaa.matchingAyahs.some(m => m.ayah.numberInSurah === 4));

    const hadyNoYaa = findMatchingAyahsForWord(ayahs, 'هدي', optsNoYaa, undefined, 'L3');
    assert.deepStrictEqual(hadyNoYaa.matchingAyahs.map(m => m.ayah.numberInSurah), [4]);

    const hudaL5NoYaa = findMatchingAyahsForWord(ayahs, 'هدى', optsNoYaa, undefined, 'L5');
    assert.deepStrictEqual(hudaL5NoYaa.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 3]);

    const hudaWithYaa = findMatchingAyahsForWord(ayahs, 'هدى', optsWithYaa, undefined, 'L3');
    assert.deepStrictEqual(hudaWithYaa.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 3, 4]);
  });

  test('4. Respects normalizeTaaMarbutaToHaaInLexical (both true & false) and options.normalizeTaaMarbuta', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'رَحْمَةٌ مِن رَّبِّكَ'),
      makeSyntheticAyah(2, 'ذِكْرُ رَحْمَهِٔ رَبِّكَ'),
      makeSyntheticAyah(3, 'مَا لَهُ مِنْ عِلْمٍ'),
    ];

    const profileTaaFalse = makeProfileWithRules(
      { normalizeTaaMarbutaToHaaInLexical: false },
      'taa_false'
    );
    const resDistinct = findMatchingAyahsForWord(
      ayahs,
      'رحمة',
      { ...DEFAULT_LEXICAL_OPTIONS, normalizeTaaMarbuta: false },
      undefined,
      'L3',
      undefined,
      profileTaaFalse
    );
    assert.deepStrictEqual(resDistinct.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    const profileTaaTrue = makeProfileWithRules(
      { normalizeTaaMarbutaToHaaInLexical: true },
      'taa_true'
    );
    const resUnified = findMatchingAyahsForWord(
      ayahs,
      'رحمة',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileTaaTrue
    );
    assert.deepStrictEqual(resUnified.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 2]);
  });

  test('5. Respects preserveStandaloneHamzaInLexical (true vs false) symmetrically on query & candidates', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'مَاءٌ فُرَاتٌ'),
      makeSyntheticAyah(2, 'مَا لَهُمْ'),
    ];

    const profileKeepHamza = makeProfileWithRules(
      { preserveStandaloneHamzaInLexical: true },
      'keep_hamza'
    );
    const resKeep = findMatchingAyahsForWord(
      ayahs,
      'ماء',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileKeepHamza
    );
    assert.deepStrictEqual(resKeep.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    const profileDropHamza = makeProfileWithRules(
      { preserveStandaloneHamzaInLexical: false },
      'drop_hamza'
    );
    const resDrop = findMatchingAyahsForWord(
      ayahs,
      'ماء',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L3',
      undefined,
      profileDropHamza
    );
    assert.deepStrictEqual(resDrop.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 2]);
  });

  test('6. Respects L3 vs L5, lemmatizationEnabled: false clamping, and تالله exclusion in L5', () => {
    const yusuf = kufiCorpus.find(s => s.number === 12)!;
    const fatiha = kufiCorpus.find(s => s.number === 1)!;

    // L5 merges الله + والله + بالله + لله + تالله (when not excluded), while L3 keeps them distinct
    const l3Allah = findMatchingAyahsForWord(fatiha.ayahs, 'الله', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3');
    const l5Allah = findMatchingAyahsForWord(fatiha.ayahs, 'الله', DEFAULT_LEXICAL_OPTIONS, undefined, 'L5');
    assert.strictEqual(l3Allah.totalOccurrences, 1); // 1:1 ٱلله (1:2 is لِلَّهِ)
    assert.strictEqual(l5Allah.totalOccurrences, 2); // 1:1 + 1:2 لِلَّهِ

    // lemmatizationEnabled: false clamps L5 -> L3
    const profileNoLemma = makeProfileWithRules({ lemmatizationEnabled: false }, 'no_lemma');
    const clampedAllah = findMatchingAyahsForWord(
      fatiha.ayahs,
      'الله',
      DEFAULT_LEXICAL_OPTIONS,
      undefined,
      'L5',
      undefined,
      profileNoLemma
    );
    assert.strictEqual(clampedAllah.totalOccurrences, l3Allah.totalOccurrences);

    // تالله must remain excluded when excludePrepositions: true even in L5
    const optsExcludePrep: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
    };
    const yusufAllL5 = findMatchingAyahsForWord(yusuf.ayahs, 'الله', DEFAULT_LEXICAL_OPTIONS, undefined, 'L5');
    const yusufNoPrepL5 = findMatchingAyahsForWord(yusuf.ayahs, 'الله', optsExcludePrep, undefined, 'L5');
    const yusufTaaAllah = findMatchingAyahsForWord(yusuf.ayahs, 'تالله', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3');
    assert.strictEqual(yusufTaaAllah.totalOccurrences, 4);
    assert.strictEqual(yusufAllL5.totalOccurrences - yusufNoPrepL5.totalOccurrences, 4);
  });

  test('7. Respects tokenization strategies (whitespace vs waw_conjunction vs morphological_clitics)', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'ذَٰلِكَ ٱلْكِتَابُ لَا رَيْبَ'),
      makeSyntheticAyah(2, 'وَبِٱلْكِتَابِ ٱلْمُنِيرِ'),
      makeSyntheticAyah(3, 'وَقَالَ وَٱلْكِتَابِ'),
    ];

    const whitespaceProfile = makeProfileWithRules({ tokenizationStrategy: 'whitespace' }, 'ws');
    const wawProfile = makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' }, 'waw');
    const cliticsProfile = makeProfileWithRules({ tokenizationStrategy: 'morphological_clitics' }, 'clitics');

    const resWs = findMatchingAyahsForWord(ayahs, 'الكتاب', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3', undefined, whitespaceProfile);
    assert.deepStrictEqual(resWs.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    const resWaw = findMatchingAyahsForWord(ayahs, 'الكتاب', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3', undefined, wawProfile);
    assert.deepStrictEqual(resWaw.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 3]);
    assert.strictEqual(resWaw.matchingAyahs[1].matchedUnits?.[0]?.surface, 'ٱلْكِتَابِ');

    const resClitics = findMatchingAyahsForWord(ayahs, 'الكتاب', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3', undefined, cliticsProfile);
    assert.deepStrictEqual(resClitics.matchingAyahs.map(m => m.ayah.numberInSurah), [1, 2, 3]);

    // Detached prefix 'و' is counted in waw_conjunction (وَبِٱلْكِتَابِ + وَقَالَ + وَٱلْكِتَابِ = 3), skipped in morphological_clitics
    const wawDetached = findMatchingAyahsForWord(ayahs, 'و', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3', undefined, wawProfile);
    const cliticsDetached = findMatchingAyahsForWord(ayahs, 'و', DEFAULT_LEXICAL_OPTIONS, undefined, 'L3', undefined, cliticsProfile);
    assert.strictEqual(wawDetached.totalOccurrences, 3);
    assert.strictEqual(cliticsDetached.totalOccurrences, 0);
  });

  test('8. Symmetric processing: query & candidate tokens transform identically under every option combination', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'فَفَهَّمْنَٰهَا سُلَيْمَٰنَ'),
      makeSyntheticAyah(2, 'أَنْزَلْنَا إِنْزَالًا'),
    ];

    // Query with vocalized diacritics and stripFaPrefix: true under stripDiacriticsInLexical: false
    const profilePreserve = makeProfileWithRules({ stripDiacriticsInLexical: false }, 'sym_preserve');
    const optsFa: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, stripFaPrefix: true };
    const symMatch = findMatchingAyahsForWord(ayahs, 'فَفَهَّمْنَٰهَا', optsFa, undefined, 'L3', undefined, profilePreserve);
    assert.deepStrictEqual(symMatch.matchingAyahs.map(m => m.ayah.numberInSurah), [1]);

    // If stripFaPrefix is enabled and wordItem is passed with pre-stripped word 'فهمناها', it must NOT double-strip second 'ف'
    const stdAnalysis = analyzeSurahLexiconWithStandard(
      1,
      { ...kufiCorpus[0], ayahs },
      { ...DEFAULT_LEXICAL_OPTIONS, stripFaPrefix: true, topWordsCount: 50 },
      BASELINE_STANDARD_PROFILE,
      'L3'
    );
    const fahhamnahaItem = stdAnalysis.allFilteredWords?.find(w => w.word === 'فهمناها');
    assert.ok(fahhamnahaItem, 'فهمناها should exist in standard lexicon');
    const fromItem = findMatchingAyahsForWord(
      ayahs,
      fahhamnahaItem.word,
      { ...DEFAULT_LEXICAL_OPTIONS, stripFaPrefix: true },
      fahhamnahaItem.mergedVariants,
      'L3',
      fahhamnahaItem.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      { wordItem: fahhamnahaItem, isTargetProcessedKey: true }
    );
    assert.strictEqual(fromItem.totalOccurrences, fahhamnahaItem.count);
  });

  test('9. Never forces DEFAULT_ORTHOGRAPHIC_RULES when user settings/wordRules exist (runtime UI + source audit)', async () => {
    const modalSource = fs.readFileSync(path.join(ROOT, 'src/components/WordVersesModal.tsx'), 'utf8');
    assert.ok(!modalSource.includes('DEFAULT_ORTHOGRAPHIC_RULES'), 'WordVersesModal must not import/force DEFAULT_ORTHOGRAPHIC_RULES');
    assert.ok(!modalSource.includes('normalizeOrthographicText'), 'WordVersesModal must not bypass central normalization with normalizeOrthographicText');
    assert.ok(!modalSource.includes('cleanArabicWord'), 'WordVersesModal must not use legacy cleanArabicWord directly');

    // Runtime check: render WordVersesModal with normalizeAlifsInLexical: false & normalizeAlef: false
    const dom = installInteractiveDomShim();
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as any);
    const customCorpusSurah: QuranSurahCorpus = {
      ...kufiCorpus[0],
      number: 999,
      name: 'اختبار',
      totalAyahs: 2,
      ayahs: [
        makeSyntheticAyah(1, 'أُذُنٌ خَيْرٍ'),
        makeSyntheticAyah(2, 'إِذْنِ رَبِّهِمْ'),
      ],
    };
    const profileNoAlifs = makeProfileWithRules({ normalizeAlifsInLexical: false }, 'modal_no_alifs');
    const optsNoAlifs: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false };

    try {
      await act(async () => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                OverlayProvider,
                null,
                React.createElement(WordVersesModal, {
                  isOpen: true,
                  onClose: () => {},
                  word: 'أذن',
                  surahName: 'اختبار',
                  surahNumber: 999,
                  totalSurahAyahs: 2,
                  corpusSurah: customCorpusSurah,
                  lexicalOptions: optsNoAlifs,
                  normalizationLevel: 'L3',
                  activeProfile: profileNoAlifs,
                })
              )
            )
          )
        );
      });

      const bodyText = dom.document.body.textContent;
      assert.ok(bodyText.includes('أُذُنٌ خَيْرٍ'), 'Modal must display Ayah 1 with أذن');
      assert.ok(!bodyText.includes('إِذْنِ رَبِّهِمْ'), 'Modal must NOT match Ayah 2 (إذن) when alef normalization is off');
    } finally {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    }
  });

  test('10. Parity between all 4 caller tools (SurahDetailModal, SurahComparator, SahabaClusterWordsAnalysis, LexicalRichnessLab) and WordVersesModal', async () => {
    const surah12 = kufiCorpus.find(s => s.number === 12)!; // Yusuf (has تالله, وهم, الله)
    const surah112 = kufiCorpus.find(s => s.number === 112)!;
    const wawNoAlifProfile = makeProfileWithRules(
      { tokenizationStrategy: 'waw_conjunction', normalizeAlifsInLexical: false, lemmatizationEnabled: true },
      'caller_parity'
    );
    const filterOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      stripWawPrefix: true,
    };

    // 10a. SurahDetailModal / SurahComparator engine parity with WordVersesModal
    const surah12Res = analyzeSurahLexiconWithStandard(12, surah12, filterOpts, wawNoAlifProfile, 'L5');
    const allahInYusuf = surah12Res.allFilteredWords!.find(w => w.word === 'الله')!;
    assert.ok(allahInYusuf);
    const modalMatchYusuf = findMatchingAyahsForWord(
      surah12.ayahs,
      allahInYusuf.word,
      surah12Res.effectiveOptions,
      allahInYusuf.mergedVariants,
      surah12Res.effectiveNormLevel,
      allahInYusuf.matchedLemmas,
      wawNoAlifProfile,
      { wordItem: allahInYusuf, isTargetProcessedKey: true }
    );
    assert.strictEqual(
      modalMatchYusuf.totalOccurrences,
      allahInYusuf.count,
      'SurahDetailModal / SurahComparator count for الله in Yusuf (with excludePrepositions+L5) must match WordVersesModal'
    );

    // 10b. SahabaClusterWordsAnalysis topWords + searchCustomWordInClusters parity
    const tokenMap = buildSurahsTokenizationMap([surah12], wawNoAlifProfile);
    const clusterResults = computeSahabaClustersAnalysis({
      surahs: kufiSurahs.filter(s => s.number === 12),
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: resolveEffectiveLexicalOptionsForWordRules(filterOpts, wawNoAlifProfile.wordRules),
      activeProfile: wawNoAlifProfile,
      effectiveNormLevel: 'L5',
    });
    const yusufCluster = clusterResults.find(c => c.clusterSurahs.some(s => s.number === 12))!;
    const clusterAllah = yusufCluster.allEntries.find(e => e.word === 'الله')!;
    assert.strictEqual(clusterAllah.count, allahInYusuf.count);

    // L3 custom contains search in clusters
    const l3ClusterResults = computeSahabaClustersAnalysis({
      surahs: kufiSurahs.filter(s => s.number === 12),
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: resolveEffectiveLexicalOptionsForWordRules(DEFAULT_LEXICAL_OPTIONS, wawNoAlifProfile.wordRules),
      activeProfile: wawNoAlifProfile,
      effectiveNormLevel: 'L3',
    });
    const containsRes = searchCustomWordInClusters({
      query: 'علم',
      clustersAnalysisData: l3ClusterResults,
      activeProfile: wawNoAlifProfile,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'contains',
    })!;
    const yusufContainsRow = containsRes.perCluster.find(r => r.clusterId === yusufCluster.clusterDef.id)!;
    const modalContainsMatch = findMatchingAyahsForWord(
      surah12.ayahs,
      yusufContainsRow.clickableWordObj.word,
      DEFAULT_LEXICAL_OPTIONS,
      yusufContainsRow.clickableWordObj.mergedVariants,
      'L3',
      yusufContainsRow.clickableWordObj.matchedLemmas,
      wawNoAlifProfile,
      {
        wordItem: yusufContainsRow.clickableWordObj,
        isTargetProcessedKey: yusufContainsRow.clickableWordObj.word === yusufContainsRow.clickableWordObj.word,
      }
    );
    assert.strictEqual(
      modalContainsMatch.totalOccurrences,
      yusufContainsRow.count,
      'SahabaClusterWordsAnalysis contains search count must match WordVersesModal occurrences'
    );

    // 10c. LexicalRichnessLab parity (analyzeSurahLexiconAdvanced -> WordVersesModal)
    const richAnalysis = analyzeSurahLexiconAdvanced(surah112, true, true, 'kufi', wawNoAlifProfile);
    const richFirst = richAnalysis.topWords[0];
    const richWordItem = {
      word: richFirst.word,
      count: richFirst.count,
      percentage: richFirst.percentage,
      mergedVariants: richFirst.variants?.map(v => ({ variant: v.variant, count: v.count })),
    };
    const richOpts = resolveEffectiveLexicalOptionsForWordRules(
      {
        ...DEFAULT_LEXICAL_OPTIONS,
        excludePrepositions: true,
        excludeConjunctions: true,
        excludeParticles: true,
        excludePronounsAndNouns: true,
      },
      wawNoAlifProfile.wordRules
    );
    const richNorm = resolveEffectiveNormLevelForWordRules('L5', wawNoAlifProfile.wordRules);
    const richModalMatch = findMatchingAyahsForWord(
      surah112.ayahs,
      richWordItem.word,
      richOpts,
      richWordItem.mergedVariants,
      richNorm,
      undefined,
      wawNoAlifProfile,
      { wordItem: richWordItem, isTargetProcessedKey: true }
    );
    assert.strictEqual(
      richModalMatch.totalOccurrences,
      richFirst.count,
      'LexicalRichnessLab top word count must match WordVersesModal occurrences'
    );

    // 10d. Source & Interactive UI check: all 4 callers pass activeProfile to WordVersesModal
    for (const relPath of [
      'src/components/SurahDetailModal.tsx',
      'src/components/SurahComparator.tsx',
      'src/components/SahabaClusterWordsAnalysis.tsx',
      'src/components/LexicalRichnessLab.tsx',
    ]) {
      const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      assert.ok(
        src.includes('activeProfile={activeProfile}'),
        `${relPath} must pass activeProfile={activeProfile} to WordVersesModal`
      );
    }
    const compSrc = fs.readFileSync(path.join(ROOT, 'src/components/SurahComparator.tsx'), 'utf8');
    assert.ok(
      compSrc.includes('wordItem: matchedWordItem'),
      'SurahComparator Shared Vocabulary handler must supply matchedWordItem'
    );

    // Interactive render of SurahComparator + SurahDetailModal + LexicalRichnessLab clicking a word opens WordVersesModal cleanly
    const dom = installInteractiveDomShim();
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as any);
    try {
      await act(async () => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              StatisticalStandardsProvider,
              null,
              React.createElement(
                QuranCorpusProvider,
                null,
                React.createElement(
                  ToolGuideProvider,
                  null,
                  React.createElement(
                    OverlayProvider,
                    null,
                    React.createElement(SurahDetailModal, {
                      surah: kufiSurahs.find(s => s.number === 112)!,
                      allSurahs: kufiSurahs,
                      letterStats: kufiLetterStats,
                      onClose: () => {},
                      onSelectSurah: () => {},
                    })
                  )
                )
              )
            )
          )
        );
      });
      const wordsTab = dom.document.getElementById('modal-tab-words');
      assert.ok(wordsTab, 'SurahDetailModal words tab must render');
      await dom.clickElement(wordsTab!);
      const clickableRow = dom.findElements(
        dom.document.body,
        el => el.tagName === 'TR' && el.textContent.includes('عرض الآيات')
      )[0];
      assert.ok(clickableRow, 'SurahDetailModal must render clickable top-word rows');
      await dom.clickElement(clickableRow!);
      assert.ok(
        dom.document.body.textContent.includes('حصر حصري:'),
        'Clicking a word row in SurahDetailModal must open WordVersesModal'
      );

      // Render LexicalRichnessLab and click a word in top-words tab
      await act(async () => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              StatisticalStandardsProvider,
              null,
              React.createElement(
                QuranCorpusProvider,
                null,
                React.createElement(
                  ToolGuideProvider,
                  null,
                  React.createElement(
                    OverlayProvider,
                    null,
                    React.createElement(LexicalRichnessLab, {})
                  )
                )
              )
            )
          )
        );
      });
      const topWordsNav = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('أعلى المفردات تواتراً')
      )[0];
      assert.ok(topWordsNav);
      await dom.clickElement(topWordsNav!);
      const firstRichCard = dom.findElements(
        dom.document.body,
        el => el.tagName === 'DIV' && el.className.includes('cursor-pointer group') && el.textContent.includes('مرة')
      )[0];
      assert.ok(firstRichCard, 'LexicalRichnessLab top-words card must render');
      await dom.clickElement(firstRichCard!);
      assert.ok(
        dom.document.body.textContent.includes('حصر حصري:'),
        'Clicking a word in LexicalRichnessLab must open WordVersesModal'
      );

      // Render SurahComparator words tab
      await act(async () => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              StatisticalStandardsProvider,
              null,
              React.createElement(
                QuranCorpusProvider,
                null,
                React.createElement(
                  ToolGuideProvider,
                  null,
                  React.createElement(
                    OverlayProvider,
                    null,
                    React.createElement(SurahComparator, {
                      surahs: kufiSurahs,
                      letterStats: kufiLetterStats,
                      initialSurahIds: [112, 114],
                    })
                  )
                )
              )
            )
          )
        );
      });
      const compWordsNav = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('الألفاظ والمعجم المشترك')
      )[0];
      assert.ok(compWordsNav);
      await dom.clickElement(compWordsNav!);
      const sharedBtn = dom.findElements(
        dom.document.body,
        el =>
          el.tagName === 'BUTTON' &&
          Boolean(el.getAttribute('title')?.includes('الحاوية للفظ'))
      )[0];
      assert.ok(sharedBtn, 'SurahComparator Shared Vocabulary button must render');
      await dom.clickElement(sharedBtn!);
      assert.ok(
        dom.document.body.textContent.includes('حصر حصري:'),
        'Clicking a shared word button in SurahComparator must open WordVersesModal'
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    }
  });

  test('11. Strictly forbids root grouping or merging distinct lexical words', () => {
    const ayahs: QuranAyah[] = [
      makeSyntheticAyah(1, 'فِي ٱلْكِتَابِ وَيَكْتُبُونَ'),
      makeSyntheticAyah(2, 'رَبِّ ٱلْعَالَمِينَ وَيَعْلَمُونَ'),
      makeSyntheticAyah(3, 'عَلَىٰ ٱلْأَعْلَىٰ وَعَلِيمٌ'),
    ];

    for (const level of ['L3', 'L5'] as const) {
      const kataba = findMatchingAyahsForWord(ayahs, 'كتب', DEFAULT_LEXICAL_OPTIONS, undefined, level);
      assert.strictEqual(kataba.totalOccurrences, 0, `${level}: كتب must not match الكتاب or يكتبون`);

      const alima = findMatchingAyahsForWord(ayahs, 'علم', DEFAULT_LEXICAL_OPTIONS, undefined, level);
      assert.strictEqual(alima.totalOccurrences, 0, `${level}: علم must not match العالمين or يعلمون`);

      const ala = findMatchingAyahsForWord(ayahs, 'على', DEFAULT_LEXICAL_OPTIONS, undefined, level);
      assert.strictEqual(ala.totalOccurrences, 1, `${level}: على must match only على, not الأعلى or عليم`);
    }
  });

  test('12. Handles paths without wordItem explicitly and predictably (including Warsh corpus & variant filter)', () => {
    const warshYusuf = madaniCorpus.find(s => s.number === 12)!;
    // Direct call without wordItem in L5
    const warshWehm = findMatchingAyahsForWord(warshYusuf.ayahs, 'وهم', undefined, undefined, 'L5');
    assert.strictEqual(warshWehm.totalOccurrences, 1);
    assert.deepStrictEqual(warshWehm.matchingAyahs.map(m => m.ayah.numberInSurah), [24]);

    // Direct call without wordItem in L3 with empty or undefined options uses DEFAULT_LEXICAL_OPTIONS + BASELINE_STANDARD_PROFILE
    const warshHemL3 = findMatchingAyahsForWord(warshYusuf.ayahs, 'هم');
    assert.strictEqual(warshHemL3.totalOccurrences, 1);
    assert.deepStrictEqual(warshHemL3.matchingAyahs.map(m => m.ayah.numberInSurah), [37]);

    // matchedUnits populated cleanly for modal variant breakdown without wordItem
    const fatiha = kufiCorpus.find(s => s.number === 1)!;
    const fatihaAllahL5 = findMatchingAyahsForWord(fatiha.ayahs, 'الله', undefined, undefined, 'L5');
    assert.strictEqual(fatihaAllahL5.matchingAyahs.length, 2);
    assert.ok(fatihaAllahL5.matchingAyahs[0].matchedUnits?.[0]?.clean === 'الله');
    assert.ok(fatihaAllahL5.matchingAyahs[1].matchedUnits?.[0]?.clean === 'لله');
  });
});
