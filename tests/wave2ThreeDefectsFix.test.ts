import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import type { QuranAyah, QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  BASELINE_STANDARD_PROFILE,
  computeStatisticalProfileHash,
  isAnalyticalSplitActive,
  isGenuineArabicWordToken,
  saveStoredStandards,
  tokenizeStatisticalUnitsDetailed,
} from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  findMatchingAyahsForWord,
  normalizeLexicalUnitWithWordRules,
  normalizeOrthography,
  resolveEffectiveLexicalOptionsForWordRules,
  stripWordPrefixesForWordRules,
} from '../src/utils/lexicalFilters';
import {
  analyzeSurahLexiconAdvanced,
  clearLexicalMetricsCache,
  isArabicFunctionWord,
} from '../src/utils/lexicalMetrics';
import {
  analyzeSurahLexiconWithStandard,
} from '../src/components/LexicalFilterControlPanel';
import {
  computeSahabaClustersAnalysis,
  buildSurahsTokenizationMap,
  searchCustomWordInClusters,
} from '../src/components/SahabaClusterWordsAnalysis';
import { WordVersesModal } from '../src/components/WordVersesModal';
import { LexicalRichnessLab } from '../src/components/LexicalRichnessLab';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { LEXICAL_NORMALIZATION_LEVELS } from '../src/utils/lexicalNormalizationMeta';

const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];

function makeProfileWithRules(
  overrides: Partial<StatisticalStandardProfile['wordRules']>,
  id = 'wave2_fix_profile'
): StatisticalStandardProfile {
  const base: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id,
    name: 'معيار اختبار الإصلاح',
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      ...overrides,
    },
  };
  return { ...base, hash: computeStatisticalProfileHash(base) };
}

function makeSyntheticAyah(num: number, textUthmani: string): QuranAyah {
  return {
    number: num,
    numberInSurah: num,
    textUthmani,
    textSimple: textUthmani,
    juz: 1,
    manzil: 1,
    page: 1,
    ruku: 1,
    hizbQuarter: 1,
    sajda: false,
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
      if (idx === -1) this.childNodes.push(newNode);
      else this.childNodes.splice(idx, 0, newNode);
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
      event.stopPropagation = event.stopPropagation || (() => {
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
    private _classes = new Set<string>();
    classList = {
      add: (...tokens: string[]) => tokens.forEach(t => this._classes.add(t)),
      remove: (...tokens: string[]) => tokens.forEach(t => this._classes.delete(t)),
      contains: (t: string) => this._classes.has(t),
      toggle: (t: string, force?: boolean) => {
        if (force === undefined) {
          if (this._classes.has(t)) { this._classes.delete(t); return false; }
          this._classes.add(t); return true;
        }
        if (force) { this._classes.add(t); return true; }
        this._classes.delete(t); return false;
      },
    };

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get id() {
      return this.attributes.get('id') || '';
    }
    set id(v: string) {
      this.attributes.set('id', v);
    }

    get className() {
      return this.attributes.get('class') || '';
    }
    set className(v: string) {
      this.attributes.set('class', v);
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

    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'disabled') this.disabled = true;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }

    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }

    hasAttribute(name: string) {
      return this.attributes.has(name);
    }

    focus() {}
    blur() {}
    scrollIntoView() {}
    scrollTo() {}
    getBoundingClientRect() {
      return { top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20 };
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
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
    }
    closest() {
      return null;
    }
  }

  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
    clear: () => {
      storageMap.clear();
    },
    get length() {
      return storageMap.size;
    },
    key: (idx: number) => Array.from(storageMap.keys())[idx] ?? null,
  };

  const doc: any = new MockElement('document');
  doc.nodeType = 9;
  doc.nodeName = '#document';
  doc.documentElement = new MockElement('html');
  doc.head = new MockElement('head');
  doc.body = new MockElement('body');
  doc.documentElement.ownerDocument = doc;
  doc.head.ownerDocument = doc;
  doc.body.ownerDocument = doc;
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = (tag: string) => {
    const el = new MockElement(tag);
    el.ownerDocument = doc;
    return el;
  };
  doc.createElementNS = (_ns: string, tag: string) => {
    const el = new MockElement(tag);
    el.ownerDocument = doc;
    return el;
  };
  doc.createTextNode = (text: string) => {
    const t = new MockTextNode(text);
    t.ownerDocument = doc;
    return t;
  };
  doc.createComment = (text: string) => {
    const c = new MockCommentNode(text);
    c.ownerDocument = doc;
    return c;
  };
  doc.getElementById = (id: string) => {
    const walk = (n: MockNode): MockElement | null => {
      if (n instanceof MockElement && n.id === id) return n;
      for (const c of n.childNodes) {
        const hit = walk(c);
        if (hit) return hit;
      }
      return null;
    };
    return walk(doc.documentElement);
  };
  doc.querySelectorAll = () => [];
  doc.querySelector = () => null;
  doc.createRange = () => ({
    setStart() {},
    setEnd() {},
    getClientRects() {
      return [];
    },
    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 };
    },
  });
  doc.createTreeWalker = (rootNode: MockNode, whatToShow = -1) => {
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
  };

  class MockEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    target: any = null;
    currentTarget: any = null;
    constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(init?.bubbles);
      this.cancelable = Boolean(init?.cancelable);
    }
  }

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const win: any = {
    document: doc,
    localStorage: mockLocalStorage,
    matchMedia: () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    ResizeObserver: MockResizeObserver,
    requestAnimationFrame: (cb: Function) => setTimeout(cb, 0),
    cancelAnimationFrame: (id: any) => clearTimeout(id),
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    Event: MockEvent,
  };
  doc.defaultView = win;

  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (MockNode as any).TEXT_NODE = 3;
  (MockNode as any).ELEMENT_NODE = 1;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_ALL: -1, SHOW_TEXT: 4, SHOW_ELEMENT: 1 };
  (globalThis as any).Event = MockEvent;
  (globalThis as any).getComputedStyle = win.getComputedStyle;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).requestAnimationFrame = win.requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = win.cancelAnimationFrame;
  (globalThis as any).localStorage = mockLocalStorage;

  const findElements = (root: MockNode, pred: (el: MockElement) => boolean): MockElement[] => {
    const res: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) res.push(n);
      n.childNodes.forEach(walk);
    };
    walk(root);
    return res;
  };

  const clickElement = async (el: MockElement) => {
    await act(async () => {
      if (el.disabled) return;
      if (el.tagName === 'INPUT' && el.type === 'checkbox') {
        el.checked = !el.checked;
      }
      el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    });
  };

  const cleanup = () => {
    (globalThis as any).window = saved.window;
    (globalThis as any).document = saved.document;
    (globalThis as any).HTMLElement = saved.HTMLElement;
    (globalThis as any).HTMLInputElement = saved.HTMLInputElement;
    (globalThis as any).HTMLSelectElement = saved.HTMLSelectElement;
    (globalThis as any).HTMLTextAreaElement = saved.HTMLTextAreaElement;
    (globalThis as any).HTMLIFrameElement = saved.HTMLIFrameElement;
    (globalThis as any).SVGElement = saved.SVGElement;
    (globalThis as any).Element = saved.Element;
    (globalThis as any).Node = saved.Node;
    (globalThis as any).Event = saved.Event;
    (globalThis as any).getComputedStyle = saved.getComputedStyle;
    (globalThis as any).ResizeObserver = saved.ResizeObserver;
    (globalThis as any).requestAnimationFrame = saved.requestAnimationFrame;
    (globalThis as any).cancelAnimationFrame = saved.cancelAnimationFrame;
    (globalThis as any).localStorage = saved.localStorage;
  };

  return { document: doc, localStorage: mockLocalStorage, findElements, clickElement, cleanup };
}

describe('Defect 1: L5 Word Evidence (matchedLemmas + findMatchingAyahsForWord + WordVersesModal)', () => {
  const baqarah = kufiCorpus.find(s => s.number === 2)!;

  test('1A. L5 + stripAlPrefix: true matches "ناس" and "أرض" from analyzeSurahLexiconWithStandard wordItem with exact count and verified generating tokens', () => {
    const optsAl: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripAlPrefix: true,
      topWordsCount: 500,
    };
    const std = analyzeSurahLexiconWithStandard(2, baqarah, optsAl, BASELINE_STANDARD_PROFILE, 'L5');

    for (const target of ['ناس', 'أرض']) {
      const item = std.allFilteredWords?.find(w => w.word === target);
      assert.ok(item, `Expected "${target}" in Al-Baqarah L5 + stripAlPrefix analysis`);
      assert.ok(item.count > 0);
      assert.ok(item.matchedLemmas && item.matchedLemmas.length > 0);

      const res = findMatchingAyahsForWord(
        baqarah.ayahs,
        item.word,
        std.effectiveOptions,
        item.mergedVariants,
        'L5',
        item.matchedLemmas,
        BASELINE_STANDARD_PROFILE,
        { wordItem: item, isTargetProcessedKey: true }
      );

      assert.strictEqual(
        res.totalOccurrences,
        item.count,
        `findMatchingAyahsForWord("${target}") must match wordItem.count (${item.count}), got ${res.totalOccurrences}`
      );
      assert.ok(res.matchingAyahs.length > 0, `"${target}" must return matching ayahs`);

      for (const matchedAyah of res.matchingAyahs) {
        assert.ok(matchedAyah.matchedUnits && matchedAyah.matchedUnits.length > 0);
        for (const u of matchedAyah.matchedUnits) {
          assert.strictEqual(u.processed, target);
        }
      }
    }
  });

  test('1B. L5 + normalizeYaa: true matches "علي" (from "على") in Al-Baqarah with exact count', () => {
    const optsYaa: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      normalizeYaa: true,
      topWordsCount: 500,
    };
    const std = analyzeSurahLexiconWithStandard(2, baqarah, optsYaa, BASELINE_STANDARD_PROFILE, 'L5');
    const item = std.allFilteredWords?.find(w => w.word === 'علي');
    assert.ok(item, 'Expected "علي" in Al-Baqarah L5 + normalizeYaa analysis');
    assert.ok(item.matchedLemmas?.includes('على'));

    const res = findMatchingAyahsForWord(
      baqarah.ayahs,
      item.word,
      std.effectiveOptions,
      item.mergedVariants,
      'L5',
      item.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      { wordItem: item, isTargetProcessedKey: true }
    );
    assert.strictEqual(res.totalOccurrences, item.count);
    assert.ok(res.matchingAyahs.length > 0);
  });

  test('1C. L5 combined prefix stripping + orthographic rules + WordVersesModal interactive consistency + pre-processed items preservation', async () => {
    const combinedOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripAlPrefix: true,
      stripWawPrefix: true,
      normalizeYaa: true,
      normalizeTaaMarbuta: true,
      topWordsCount: 500,
    };
    const profile = makeProfileWithRules(
      { normalizeAlifsInLexical: false, lemmatizationEnabled: true },
      'defect1_combo'
    );
    const std = analyzeSurahLexiconWithStandard(2, baqarah, combinedOpts, profile, 'L5');

    // Verify multiple real buckets (including combined prefix + orthography items)
    const sampleItems = (std.allFilteredWords || []).filter(w =>
      ['ناس', 'علي', 'صلاه', 'الله'].includes(w.word)
    );
    assert.ok(sampleItems.length >= 3);

    for (const item of sampleItems) {
      const res = findMatchingAyahsForWord(
        baqarah.ayahs,
        item.word,
        std.effectiveOptions,
        item.mergedVariants,
        'L5',
        item.matchedLemmas,
        profile,
        { wordItem: item, isTargetProcessedKey: true }
      );
      assert.strictEqual(
        res.totalOccurrences,
        item.count,
        `Combined L5 parity failed for "${item.word}"`
      );
    }

    // Pre-processed multi-bucket matchedLemmas (e.g. SahabaClusterWordsAnalysis L5 contains search with stripFaPrefix) must NOT double-strip
    const syntheticAyahs = [
      makeSyntheticAyah(1, 'فَفَهَّمْنَٰهَا سُلَيْمَٰنَ عَلِمَ'),
    ];
    const optsFa: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, stripFaPrefix: true };
    const preProcessedItem = {
      word: 'علم',
      count: 2,
      percentage: 100,
      matchedLemmas: ['فهمناها', 'علم'],
      matchedLemmasProvenance: 'processed_keys' as const,
    };
    const noDoubleStrip = findMatchingAyahsForWord(
      syntheticAyahs,
      'علم',
      optsFa,
      undefined,
      'L5',
      preProcessedItem.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      {
        wordItem: preProcessedItem,
        isTargetProcessedKey: true,
        matchedLemmasProvenance: preProcessedItem.matchedLemmasProvenance,
      }
    );
    assert.strictEqual(noDoubleStrip.totalOccurrences, 2, 'Pre-processed L5 keys must not be double-stripped');

    // Also test real SahabaClusterWordsAnalysis searchCustomWordInClusters L5 multi-bucket output against findMatchingAyahsForWord
    const tokenMap = buildSurahsTokenizationMap([baqarah], BASELINE_STANDARD_PROFILE);
    const baqarahSurahData: SurahData = kufiSurahs.find(s => s.number === 2)!;
    const clusterRes = computeSahabaClustersAnalysis({
      surahs: [baqarahSurahData],
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: resolveEffectiveLexicalOptionsForWordRules(optsFa, BASELINE_STANDARD_PROFILE.wordRules),
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });
    const searchSummary = searchCustomWordInClusters({
      query: 'علم',
      clustersAnalysisData: clusterRes,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveLexicalOptions: resolveEffectiveLexicalOptionsForWordRules(optsFa, BASELINE_STANDARD_PROFILE.wordRules),
      effectiveNormLevel: 'L5',
      searchMatchMode: 'contains',
    });
    assert.ok(searchSummary, 'Expected non-null searchCustomWordInClusters result');
    const baqarahClusterMatch = searchSummary.perCluster.find(c => c.count > 0 && (c.clickableWordObj.matchedLemmas?.length ?? 0) > 1);
    assert.ok(baqarahClusterMatch, 'Expected multi-lemma cluster search match in Al-Baqarah');
    const realClusterCheck = findMatchingAyahsForWord(
      baqarah.ayahs,
      baqarahClusterMatch.clickableWordObj.word,
      optsFa,
      baqarahClusterMatch.clickableWordObj.mergedVariants,
      'L5',
      baqarahClusterMatch.clickableWordObj.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      { wordItem: baqarahClusterMatch.clickableWordObj, isTargetProcessedKey: true }
    );
    assert.strictEqual(
      realClusterCheck.totalOccurrences,
      baqarahClusterMatch.count,
      'Real Sahaba cluster L5 multi-bucket search count must match findMatchingAyahsForWord'
    );

    // Interactive WordVersesModal render check for "ناس" in Al-Baqarah L5 + stripAlPrefix
    const nasStd = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      { ...DEFAULT_LEXICAL_OPTIONS, stripAlPrefix: true, topWordsCount: 50 },
      BASELINE_STANDARD_PROFILE,
      'L5'
    );
    const nasItem = nasStd.allFilteredWords!.find(w => w.word === 'ناس')!;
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
              QuranCorpusProvider,
              null,
              React.createElement(
                OverlayProvider,
                null,
                React.createElement(WordVersesModal, {
                  isOpen: true,
                  onClose: () => {},
                  word: nasItem.word,
                  wordItem: nasItem,
                  surahName: baqarah.name,
                  surahNumber: 2,
                  totalSurahAyahs: baqarah.ayahs.length,
                  corpusSurah: baqarah,
                  lexicalOptions: nasStd.effectiveOptions,
                  normalizationLevel: 'L5',
                  activeProfile: BASELINE_STANDARD_PROFILE,
                })
              )
            )
          )
        );
      });
      const text = dom.document.body.textContent;
      assert.ok(text.includes('حصر حصري:'), 'WordVersesModal must render matching verses for L5 stripped wordItem');
      assert.ok(!text.includes('لم يتم العثور على مواضع'), 'WordVersesModal must not show 0 matches for ناس in L5');
    } finally {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    }
  });
});

describe('Defect 2: L3 Stopwords Boundary (no L5 leakage in L3)', () => {
  const baqarah = kufiCorpus.find(s => s.number === 2)!;

  test('2A. Al-Baqarah (Hafs) L3 + excludeStopwords keeps prefixed tokens (ولا، وما، فإن، فلا، وإن)', () => {
    clearLexicalMetricsCache();
    const l3All = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', BASELINE_STANDARD_PROFILE);
    const l3NoStop = analyzeSurahLexiconAdvanced(baqarah, true, false, 'kufi', BASELINE_STANDARD_PROFILE);

    for (const tok of ['ولا', 'وما', 'فإن', 'فلا', 'وإن']) {
      const expected = l3All.rawWordCounts?.[tok] || 0;
      assert.ok(expected > 0, `Expected "${tok}" in Al-Baqarah L3 all-words`);
      assert.strictEqual(
        l3NoStop.rawWordCounts?.[tok] || 0,
        expected,
        `L3 + excludeStopwords must preserve "${tok}" (${expected}), not collapse it via L5`
      );
    }

    // Standalone L3 stopwords must still be excluded
    for (const sw of ['في', 'من', 'على', 'لا', 'ما', 'إن', 'هم', 'هو', 'الذين']) {
      assert.strictEqual(
        l3NoStop.rawWordCounts?.[sw] || 0,
        0,
        `Standalone L3 stopword "${sw}" must still be excluded`
      );
    }
  });

  test('2B. Exact N, V, and stopwordsExcludedCount parity between analyzeSurahLexiconAdvanced and analyzeSurahLexiconWithStandard in L3', () => {
    clearLexicalMetricsCache();
    const allStopOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      excludeConjunctions: true,
      excludeParticles: true,
      excludePronounsAndNouns: true,
      ttrCalculationMode: 'filtered',
    };

    const profiles: StatisticalStandardProfile[] = [
      BASELINE_STANDARD_PROFILE,
      makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' }, 'p_waw'),
      makeProfileWithRules({ tokenizationStrategy: 'morphological_clitics' }, 'p_clitics'),
    ];

    for (const prof of profiles) {
      const adv = analyzeSurahLexiconAdvanced(baqarah, true, false, 'kufi', prof);
      const std = analyzeSurahLexiconWithStandard(2, baqarah, allStopOpts, prof, 'L3');
      assert.strictEqual(
        adv.totalTokens,
        std.totalFilteredTokens,
        `L3 N parity mismatch for strategy ${prof.wordRules.tokenizationStrategy}`
      );
      assert.strictEqual(
        adv.uniqueTypes,
        std.uniqueFilteredWords,
        `L3 V parity mismatch for strategy ${prof.wordRules.tokenizationStrategy}`
      );
      assert.strictEqual(
        adv.stopwordsExcludedCount,
        std.excludedTokensCount,
        `L3 excluded count parity mismatch for strategy ${prof.wordRules.tokenizationStrategy}`
      );
    }
  });

  test('2C. L5 stopword unification remains preserved without regression', () => {
    clearLexicalMetricsCache();
    const l5NoStop = analyzeSurahLexiconAdvanced(baqarah, true, true, 'kufi', BASELINE_STANDARD_PROFILE);

    for (const tok of ['ولا', 'وما', 'فإن', 'فلا', 'وإن']) {
      assert.strictEqual(
        l5NoStop.rawWordCounts?.[tok] || 0,
        0,
        `In L5, "${tok}" must still unify and be excluded as a stopword`
      );
    }
  });

  test('2D. Direct isArabicFunctionWord L3 boundary never applies L5 canonical lemmatization', () => {
    assert.strictEqual(isArabicFunctionWord('ولا', { inputStage: 'l3' }), false);
    assert.strictEqual(isArabicFunctionWord('وَلَا', { inputStage: 'raw', unifyLemmas: false }), false);
    assert.strictEqual(isArabicFunctionWord('وهم', { inputStage: 'l3' }), false);
    assert.strictEqual(isArabicFunctionWord('فان', { inputStage: 'l3' }), false);
    assert.strictEqual(isArabicFunctionWord('تالله', { inputStage: 'l3' }), true);
    assert.strictEqual(isArabicFunctionWord('وَلَا', { inputStage: 'raw', unifyLemmas: true }), true);
  });
});

describe('Defect 3: LexicalRichnessLab UI & lemmatizationEnabled Alignment', () => {
  test('3A. When active profile has lemmatizationEnabled: false, LexicalRichnessLab displays L3, disables L5 button, and runs L3 engine', async () => {
    clearLexicalMetricsCache();
    const dom = installInteractiveDomShim();
    const disabledProfile = makeProfileWithRules({ lemmatizationEnabled: false }, 'rich_no_lemma');
    saveStoredStandards({
      version: 1,
      activeProfileId: disabledProfile.id,
      customProfiles: [disabledProfile],
    });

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
                    React.createElement(LexicalRichnessLab, {})
                  )
                )
              )
            )
          )
        );
      });

      // Meta strip must reflect L3, NOT L5
      const initialText = dom.document.body.textContent;
      assert.ok(
        initialText.includes(LEXICAL_NORMALIZATION_LEVELS.L3.label),
        'Meta strip must display L3 when lemmatizationEnabled is false'
      );
      assert.ok(
        !initialText.includes(LEXICAL_NORMALIZATION_LEVELS.L5.label),
        'Meta strip must NOT display L5 as active when lemmatizationEnabled is false'
      );

      // Switch to Top Words tab: must compute L3 (لله distinct from الله in Al-Fatihah, no L5 badge)
      const topWordsNav = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('أعلى المفردات تواتراً')
      )[0];
      await dom.clickElement(topWordsNav!);
      const topWordsText = dom.document.body.textContent;
      assert.ok(!topWordsText.includes('أصل معجمي موحد'), 'Must NOT display L5 badge in top-words when lemmatizationEnabled is false');
      assert.ok(topWordsText.includes('لله'), 'Al-Fatihah L3 must keep لله distinct from الله');

      // Open text filters drawer and check L5 button is disabled and explainer shows L3
      const filtersBtn = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('معالجة النص والفلاتر')
      )[0];
      assert.ok(filtersBtn);
      await dom.clickElement(filtersBtn!);

      const l5Btn = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes(LEXICAL_NORMALIZATION_LEVELS.L5.label)
      )[0];
      assert.ok(l5Btn, 'L5 toggle button must render inside filters drawer');
      assert.strictEqual(l5Btn.disabled, true, 'L5 button must be disabled when lemmatizationEnabled is false');
      assert.ok(
        dom.document.body.textContent.includes('معطّل في قواعد الكلمات للمعيار النشط'),
        'Filters drawer must explain why L5 is disabled'
      );

      // Clicking disabled L5 button must keep L3 active
      await dom.clickElement(l5Btn);
      assert.ok(!dom.document.body.textContent.includes('أصل معجمي موحد'));
    } finally {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    }
  });

  test('3B. Toggling lemmatizationEnabled false <-> true keeps UI/engine synchronized without losing excludeStopwords preference', async () => {
    clearLexicalMetricsCache();
    const dom = installInteractiveDomShim();
    const startDisabled = makeProfileWithRules({ lemmatizationEnabled: false }, 'toggle_profile');
    saveStoredStandards({
      version: 1,
      activeProfileId: startDisabled.id,
      customProfiles: [startDisabled],
    });

    const RuleToggleHarness: React.FC = () => {
      const { updateActiveProfileRules, activeProfile } = useStatisticalStandards();
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            id: 'harness-toggle-lemma',
            type: 'button',
            onClick: () =>
              updateActiveProfileRules(prev => ({
                ...prev,
                wordRules: {
                  ...prev.wordRules,
                  lemmatizationEnabled: !prev.wordRules.lemmatizationEnabled,
                },
              })),
          },
          activeProfile.wordRules.lemmatizationEnabled ? 'enabled' : 'disabled'
        ),
        React.createElement(LexicalRichnessLab, {})
      );
    };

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
                    React.createElement(RuleToggleHarness)
                  )
                )
              )
            )
          )
        );
      });

      // Open filters drawer and enable "المفردات الدلالية" (excludeStopwords = true) while lemmatizationEnabled is false
      const filtersBtn = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('معالجة النص والفلاتر')
      )[0];
      await dom.clickElement(filtersBtn!);
      const semanticBtn = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('المفردات الدلالية')
      )[0];
      await dom.clickElement(semanticBtn!);
      assert.ok(dom.document.body.textContent.includes('المفردات الدلالية'));

      // Now enable lemmatizationEnabled: true
      const toggleHarnessBtn = dom.document.getElementById('harness-toggle-lemma')!;
      await dom.clickElement(toggleHarnessBtn);
      assert.strictEqual(toggleHarnessBtn.textContent, 'enabled');

      const l5BtnAfterEnable = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes(LEXICAL_NORMALIZATION_LEVELS.L5.label)
      )[0];
      assert.strictEqual(l5BtnAfterEnable.disabled, false, 'L5 button must re-enable when lemmatizationEnabled becomes true');

      // Switch to Top Words and confirm L5 is active and excludeStopwords was preserved
      const topWordsNav = dom.findElements(
        dom.document.body,
        el => el.tagName === 'BUTTON' && el.textContent.includes('أعلى المفردات تواتراً')
      )[0];
      await dom.clickElement(topWordsNav!);
      assert.ok(dom.document.body.textContent.includes('أصل معجمي موحد'), 'Top-words must show L5 badge after enabling lemmatization');
      assert.ok(dom.document.body.textContent.includes('المفردات الدلالية'), 'excludeStopwords must remain preserved across rule change');

      // Toggle back to lemmatizationEnabled: false -> immediately reverts to L3 UI + engine
      await dom.clickElement(toggleHarnessBtn);
      assert.strictEqual(toggleHarnessBtn.textContent, 'disabled');
      assert.ok(!dom.document.body.textContent.includes('أصل معجمي موحد'), 'Top-words must drop L5 badge when lemmatizationEnabled returns to false');
      assert.ok(dom.document.body.textContent.includes(LEXICAL_NORMALIZATION_LEVELS.L3.label));
    } finally {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    }
  });
});
