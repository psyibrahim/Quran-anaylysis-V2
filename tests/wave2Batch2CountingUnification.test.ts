import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { SimpleQuranDashboard } from '../src/components/SimpleQuranDashboard';
import { SahabaClustersCharts } from '../src/components/SahabaClustersCharts';
import { SahabaLetterHeatmap } from '../src/components/SahabaLetterHeatmap';
import { LetterRankingModal } from '../src/components/LetterRankingModal';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  getTerminalCategories,
  tokenizeStatisticalUnitsDetailed,
} from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

function buildMorphologicalProfile(): StatisticalStandardProfile {
  const base: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_morph_clitics',
    name: 'معيار اختبار التجزئة الصرفية',
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics',
    },
  };
  return {
    ...base,
    hash: computeStatisticalProfileHash(base),
  };
}

function installMinimalDom() {
  const keys = [
    'window',
    'document',
    'HTMLElement',
    'HTMLIFrameElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLTextAreaElement',
    'HTMLButtonElement',
    'SVGElement',
    'Element',
    'Node',
    'NodeFilter',
    'getComputedStyle',
    'localStorage',
    'ResizeObserver',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ] as const;
  const saved: Record<string, any> = {};
  for (const k of keys) saved[k] = (globalThis as any)[k];

  class MockNode {
    static ELEMENT_NODE = 1;
    static TEXT_NODE = 3;
    static COMMENT_NODE = 8;
    static DOCUMENT_NODE = 9;
    nodeType: number;
    nodeName: string;
    childNodes: MockNode[] = [];
    parentNode: MockNode | null = null;
    ownerDocument: any = null;
    nodeValue: string | null = null;
    constructor(nodeType: number, nodeName: string) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
    }
    get parentElement(): MockElement | null {
      return this.parentNode && this.parentNode.nodeType === 1
        ? (this.parentNode as unknown as MockElement)
        : null;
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
    contains(other: MockNode | null): boolean {
      let cur: MockNode | null = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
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
      if (val) {
        const t = new MockNode(3, '#text');
        t.nodeValue = String(val);
        t.ownerDocument = this.ownerDocument;
        this.appendChild(t);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {
      setProperty() {},
      getPropertyValue: () => '',
      removeProperty() {},
    };
    listeners = new Map<string, Set<Function>>();
    type = '';
    className = '';
    _value = '';
    _selected = false;
    defaultSelected = false;
    disabled = false;
    classList = {
      add() {},
      remove() {},
      contains: () => false,
      toggle() {},
    };
    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }
    get id(): string {
      return this.attributes.get('id') || '';
    }
    set id(val: string) {
      this.attributes.set('id', String(val));
    }
    get value(): string {
      return this._value;
    }
    set value(v: string) {
      this._value = String(v ?? '');
    }
    get selected(): boolean {
      return this._selected;
    }
    set selected(val: boolean) {
      const next = Boolean(val);
      this._selected = next;
      if (
        next &&
        this.tagName === 'OPTION' &&
        this.parentNode instanceof MockElement &&
        this.parentNode.tagName === 'SELECT'
      ) {
        for (const opt of this.parentNode.options) {
          if (opt !== this) opt._selected = false;
        }
      }
    }
    get options(): MockElement[] {
      const result: MockElement[] = [];
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (child.tagName === 'OPTION') result.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return result;
    }
    get clientWidth() {
      return 800;
    }
    get clientHeight() {
      return 400;
    }
    get offsetWidth() {
      return 800;
    }
    get offsetHeight() {
      return 400;
    }
    getBoundingClientRect() {
      return {
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 800,
        bottom: 400,
        width: 800,
        height: 400,
        toJSON() {},
      };
    }
    getClientRects() {
      return [this.getBoundingClientRect()];
    }
    setAttribute(name: string, val: string) {
      this.attributes.set(name, String(val));
      if (name === 'class') this.className = String(val);
      if (name === 'type') this.type = String(val);
      if (name === 'value') this._value = String(val);
      if (name === 'disabled') this.disabled = val !== 'false';
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
    }
    addEventListener(t: string, fn: Function) {
      if (!this.listeners.has(t)) this.listeners.set(t, new Set());
      this.listeners.get(t)!.add(fn);
    }
    removeEventListener(t: string, fn: Function) {
      this.listeners.get(t)?.delete(fn);
    }
    dispatchEvent(evt: any) {
      const e = evt || {};
      e.target = this;
      e.preventDefault = e.preventDefault || (() => {});
      e.stopPropagation = e.stopPropagation || (() => {
        e.cancelBubble = true;
      });
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          e.currentTarget = cur;
          for (const fn of Array.from(cur.listeners.get(e.type) || [])) {
            fn.call(cur, e);
          }
        }
        if (e.cancelBubble || e.bubbles === false) break;
        cur = cur.parentNode;
      }
      return true;
    }
    focus() {
      if (this.ownerDocument) this.ownerDocument.activeElement = this;
    }
    scrollTo() {}
    getElementsByClassName(className: string): MockElement[] {
      const target = String(className || '').trim();
      const results: MockElement[] = [];
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            const cls = (child.className || child.getAttribute('class') || '').split(/\s+/);
            if (target && cls.includes(target)) results.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return results;
    }
    querySelectorAll(selector: string): MockElement[] {
      const results: MockElement[] = [];
      const parts = String(selector || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const matchesPart = (el: MockElement, part: string): boolean => {
        const tag = el.tagName.toLowerCase();
        if (part.includes(':not([disabled])') && el.disabled) return false;
        const clean = part.replace(/:not\([^)]*\)/g, '').trim();
        if (clean === 'button' || clean === 'input' || clean === 'select' || clean === 'textarea') {
          return tag === clean;
        }
        if (clean === '[href]') return el.getAttribute('href') !== null;
        if (clean === '[tabindex]') return el.getAttribute('tabindex') !== null;
        if (clean.startsWith('#')) return el.id === clean.slice(1);
        if (clean.startsWith('.')) {
          return (el.className || '').split(/\s+/).includes(clean.slice(1));
        }
        return tag === clean.toLowerCase();
      };
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (parts.some(p => matchesPart(child, p))) results.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return results;
    }
    querySelector(selector: string): MockElement | null {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  class MockHTMLIFrameElement extends MockElement {}
  class MockHTMLInputElement extends MockElement {
    checked = false;
  }
  class MockHTMLSelectElement extends MockElement {}
  class MockHTMLTextAreaElement extends MockElement {}
  class MockHTMLButtonElement extends MockElement {}

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement(tag: string) {
      if (tag === 'input') return new MockHTMLInputElement(tag, doc);
      if (tag === 'select') return new MockHTMLSelectElement(tag, doc);
      if (tag === 'textarea') return new MockHTMLTextAreaElement(tag, doc);
      if (tag === 'button') return new MockHTMLButtonElement(tag, doc);
      return new MockElement(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new MockElement(tag, doc);
    },
    createTextNode(text: string) {
      const n = new MockNode(3, '#text');
      n.nodeValue = String(text);
      n.ownerDocument = doc;
      return n;
    },
    createComment(text: string) {
      const n = new MockNode(8, '#comment');
      n.nodeValue = String(text);
      n.ownerDocument = doc;
      return n;
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    getElementById(id: string) {
      const findById = (node: MockNode): MockElement | null => {
        if (node instanceof MockElement && node.id === id) return node;
        for (const ch of node.childNodes) {
          const hit = findById(ch);
          if (hit) return hit;
        }
        return null;
      };
      return findById(doc.documentElement);
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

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

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    innerWidth: 1280,
    innerHeight: 800,
    ResizeObserver: MockResizeObserver,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
    getComputedStyle: () => ({
      direction: 'rtl',
      display: '',
      width: '800px',
      height: '400px',
      boxSizing: 'border-box',
      paddingLeft: '0px',
      paddingRight: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      getPropertyValue: () => '',
    }),
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLButtonElement: MockHTMLButtonElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
  };
  doc.defaultView = mockWindow;

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockHTMLIFrameElement;
  (globalThis as any).HTMLInputElement = MockHTMLInputElement;
  (globalThis as any).HTMLSelectElement = MockHTMLSelectElement;
  (globalThis as any).HTMLTextAreaElement = MockHTMLTextAreaElement;
  (globalThis as any).HTMLButtonElement = MockHTMLButtonElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_ALL: -1, SHOW_TEXT: 4, SHOW_ELEMENT: 1 };
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).requestAnimationFrame = (cb: Function) => setTimeout(cb, 0);
  (globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id);

  return {
    document: doc,
    restore() {
      for (const k of keys) {
        if (saved[k] === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = saved[k];
      }
    },
  };
}

function findButtonIncludingText(root: any, snippet: string): any {
  let found: any = null;
  const walk = (n: any) => {
    if (found || !n) return;
    if (n.nodeType === 1 && n.tagName === 'BUTTON' && n.textContent.includes(snippet)) {
      found = n;
      return;
    }
    for (const ch of n.childNodes || []) walk(ch);
  };
  walk(root);
  return found;
}

function findAllElementsByTag(root: any, tagName: string): any[] {
  const results: any[] = [];
  const target = tagName.toUpperCase();
  const walk = (n: any) => {
    if (!n) return;
    if (n.nodeType === 1 && n.tagName === target) results.push(n);
    for (const ch of n.childNodes || []) walk(ch);
  };
  walk(root);
  return results;
}

test('1. SimpleQuranDashboard unifies word/analytical counts, charCount via analyzeTextWithStandard, and TTR/longestAyah denominator', async () => {
  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const morphProfile = buildMorphologicalProfile();
  let apiRef: {
    setActiveProfileId: (id: string) => void;
    setActiveMushaf: (m: 'kufi' | 'madani') => void;
    corpusCtx: ReturnType<typeof useQuranCorpus>;
  } | null = null;

  const Harness: React.FC = () => {
    const corpusCtx = useQuranCorpus();
    const stdCtx = useStatisticalStandards();
    apiRef = {
      setActiveProfileId: stdCtx.setActiveProfileId,
      setActiveMushaf: corpusCtx.setActiveMushaf,
      corpusCtx,
    };
    return React.createElement(SimpleQuranDashboard, {
      onSwitchToAdvanced: () => {},
      onOpenInReader: () => {},
      onCompareWith: () => {},
      onOpenSurahDetail: () => {},
    });
  };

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
              StatisticalStandardsProvider,
              null,
              React.createElement(Harness)
            )
          )
        )
      );
    });

    // Save custom morph profile inside provider
    // Re-render with custom profile registered via DOM/context
    await act(async () => {
      // Nothing yet: verify baseline Al-Fatihah first
    });

    const baselineText = container.textContent;
    assert.ok(baselineText.includes('29كلمة'), `Expected 29 orthographic words on baseline, got snippet`);
    assert.ok(baselineText.includes('139 حرفاً'), `Expected 139 chars on baseline`);
    // Ayah #7 charCount = 43 (NOT raw diacritics length 82), ratio = 9/29 = 31.0%
    assert.ok(baselineText.includes('عدد الحروف: 43 حرفاً'), 'Longest ayah charCount must use analyzeTextWithStandard (43)');
    assert.ok(baselineText.includes('تشكل 31.0% من كلمات السورة'), 'Baseline longest ayah ratio must be 9/29 = 31.0%');
    // Ayah #3 charCount = 12 (NOT 22)
    assert.ok(baselineText.includes('عدد الحروف: 12 حرفاً'), 'Shortest ayah charCount must use analyzeTextWithStandard (12)');

    // Register and activate morphological_clitics profile directly via localStorage + remount or saveCustomProfile
    env.document.defaultView.localStorage.setItem(
      'sfl_statistical_standards_v1',
      JSON.stringify({
        version: 1,
        activeProfileId: morphProfile.id,
        customProfiles: [morphProfile],
      })
    );

    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            QuranCorpusProvider,
            null,
            React.createElement(
              StatisticalStandardsProvider,
              { key: 'morph-provider' },
              React.createElement(Harness)
            )
          )
        )
      );
    });

    const morphText = container.textContent;
    assert.ok(morphText.includes('إجمالي الوحدات التحليلية'), 'Dashboard card must label analytical units');
    assert.ok(morphText.includes('30وحدة'), 'Al-Fatihah analytical total must be 30');
    assert.ok(morphText.includes('29 كلمة إملائية'), 'Orthographic count (29) must remain clearly separated');
    // Longest ayah ratio MUST use analytical denominator 30: 9/30 = 30.0% (NOT 9/29 = 31.0%)
    assert.ok(morphText.includes('تشكل 30.0% من الوحدات التحليلية للسورة'), 'Longest ayah ratio under clitics must use analytical denominator (9/30 = 30.0%)');
    assert.ok(morphText.includes('عدد الحروف: 43 وحدة حرفية'), 'Non-baseline profile renders charCount with وحدة حرفية unit');

    // Verify Surah 2 (Al-Baqarah) longest ayah (#282) uses analytical denominator too (no mixed ratio!)
    const nextSurahBtn = findAllElementsByTag(container, 'button').find(b => b.getAttribute('title') === 'السورة التالية');
    assert.ok(nextSurahBtn, 'Next surah button must exist');
    await act(async () => {
      nextSurahBtn.dispatchEvent({ type: 'click', bubbles: true });
    });

    const s2Morph = getEffectiveSurahsAndStats(
      apiRef!.corpusCtx.kufiDataset.corpus,
      apiRef!.corpusCtx.kufiDataset.surahs,
      apiRef!.corpusCtx.kufiDataset.letterStats,
      morphProfile,
      'kufi',
      apiRef!.corpusCtx.kufiDataset.macroStats
    ).surahs[1];
    const s2Corpus = apiRef!.corpusCtx.kufiDataset.corpus[1];
    const ayah282 = s2Corpus.ayahs.find(a => a.numberInSurah === 282)!;
    const ayah282Analytical = tokenizeStatisticalUnitsDetailed(ayah282.textUthmani || ayah282.textSimple, morphProfile).length;
    const ayah282Chars = analyzeTextWithStandard(ayah282.textUthmani || ayah282.textSimple, morphProfile).totalUnits;
    const expectedBaqarahRatio = ((ayah282Analytical / (s2Morph.totalAnalyticalUnits || 1)) * 100).toFixed(1);
    assert.ok(s2Morph.totalAnalyticalUnits! > s2Morph.totalWords, 'Al-Baqarah must have more analytical units than orthographic words');
    assert.ok(container.textContent.includes(`عدد الحروف: ${ayah282Chars} وحدة حرفية`), 'Baqarah 282 charCount must match analyzeTextWithStandard');
    assert.ok(
      container.textContent.includes(`تشكل ${expectedBaqarahRatio}% من الوحدات التحليلية للسورة`),
      `Baqarah 282 ratio must use analytical denominator (${expectedBaqarahRatio}%)`
    );

    // Check Tab 2 Vocab TTR card uses analytical TTR on Al-Fatihah (86.7% not 89.7%)
    const prevSurahBtn = findAllElementsByTag(container, 'button').find(b => b.getAttribute('title') === 'السورة السابقة');
    await act(async () => {
      prevSurahBtn!.dispatchEvent({ type: 'click', bubbles: true });
    });
    const vocabTabBtn = findButtonIncludingText(container, 'قاموس الكلمات');
    assert.ok(vocabTabBtn);
    await act(async () => {
      vocabTabBtn.dispatchEvent({ type: 'click', bubbles: true });
    });
    assert.ok(
      container.textContent.includes('ماذا يعني التنوع المعجمي (86.7%)؟'),
      'Vocab TTR explanation card must show analytical TTR (86.7%) matching top KPI card'
    );
    assert.ok(
      !container.textContent.includes('89.7%'),
      'Orthographic TTR (89.7%) must not leak into analytical TTR explanation'
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});

test('2. SahabaClustersCharts aligns header total (80,044), C3 total (9,974 / 12.46%), drill-down sum, and labels across whitespace <-> morphological_clitics', async () => {
  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const morphProfile = buildMorphologicalProfile();

  const ChartsWrapper: React.FC<{ useMorph: boolean; mushaf?: 'kufi' | 'madani' }> = ({
    useMorph,
    mushaf = 'kufi',
  }) => {
    const corpusCtx = useQuranCorpus();
    const stdCtx = useStatisticalStandards();
    const profile = useMorph ? morphProfile : BASELINE_STANDARD_PROFILE;
    const dataset = mushaf === 'madani' ? corpusCtx.madaniDataset : corpusCtx.kufiDataset;

    React.useEffect(() => {
      if (useMorph) {
        stdCtx.saveCustomProfile(morphProfile);
      } else {
        stdCtx.resetToBaseline();
      }
    }, [useMorph]);

    React.useEffect(() => {
      if (corpusCtx.activeMushaf !== mushaf) {
        corpusCtx.setActiveMushaf(mushaf);
      }
    }, [mushaf]);

    const effective = getEffectiveSurahsAndStats(
      dataset.corpus,
      dataset.surahs,
      dataset.letterStats,
      profile,
      mushaf,
      dataset.macroStats
    );

    return React.createElement(SahabaClustersCharts, {
      section: 'rhythm-volume',
      surahs: effective.surahs,
      similarityMatrix: dataset.similarityMatrix,
      onSelectSurah: () => {},
    });
  };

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
              StatisticalStandardsProvider,
              null,
              React.createElement(ChartsWrapper, { useMorph: false, mushaf: 'kufi' })
            )
          )
        )
      );
    });

    // Switch to Volume tab & click C3
    const volumeBtn = findButtonIncludingText(container, 'الكتلة النصية');
    assert.ok(volumeBtn);
    await act(async () => {
      volumeBtn.dispatchEvent({ type: 'click', bubbles: true });
    });
    assert.ok(container.textContent.includes('77,430 كلمة'), 'Baseline header must show 77,430 كلمة');

    const c3Btn = findButtonIncludingText(container, '3·');
    assert.ok(c3Btn);
    await act(async () => {
      c3Btn.dispatchEvent({ type: 'click', bubbles: true });
    });
    assert.ok(container.textContent.includes('9,709 كلمة (12.54% من المصحف)'), 'Baseline C3 footer must show 9,709 كلمة');

    // Switch to morphological_clitics
    await act(async () => {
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
              React.createElement(ChartsWrapper, { useMorph: true, mushaf: 'kufi' })
            )
          )
        )
      );
    });

    assert.ok(
      container.textContent.includes('80,044 وحدة تحليلية'),
      `Morphological header must show 80,044 وحدة تحليلية (not 77,430)`
    );
    assert.ok(
      !container.textContent.includes('77,430'),
      'Orthographic 77,430 must not appear as header total under morphological_clitics'
    );
    assert.ok(
      container.textContent.includes('9,974 وحدة تحليلية (12.46% من المصحف)'),
      'Morphological C3 footer must show 9,974 وحدة تحليلية (12.46%)'
    );
    assert.ok(
      container.textContent.includes('و/آ'),
      'Rhythm unit label must reflect و/آ when analytical split is active'
    );

    // Switch back to whitespace and confirm instant revert to 77,430 and 9,709
    await act(async () => {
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
              React.createElement(ChartsWrapper, { useMorph: false, mushaf: 'kufi' })
            )
          )
        )
      );
    });

    assert.ok(container.textContent.includes('77,430 كلمة'));
    assert.ok(container.textContent.includes('9,709 كلمة (12.54% من المصحف)'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});

test('3. SahabaLetterHeatmap updates density denominators across activeProfile (whitespace vs morphological_clitics vs dotless) and activeMushaf (kufi vs madani)', async () => {
  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const morphProfile = buildMorphologicalProfile();
  let capturedKufiC1AlifCount = 0;

  const HeatmapWrapper: React.FC<{
    profile: StatisticalStandardProfile;
    mushaf: 'kufi' | 'madani';
  }> = ({ profile, mushaf }) => {
    const corpusCtx = useQuranCorpus();
    const stdCtx = useStatisticalStandards();
    const dataset = mushaf === 'madani' ? corpusCtx.madaniDataset : corpusCtx.kufiDataset;

    React.useEffect(() => {
      if (profile.id === BASELINE_STANDARD_PROFILE.id) {
        stdCtx.resetToBaseline();
      } else {
        stdCtx.saveCustomProfile(profile);
      }
    }, [profile.id]);

    React.useEffect(() => {
      if (corpusCtx.activeMushaf !== mushaf) {
        corpusCtx.setActiveMushaf(mushaf);
      }
    }, [mushaf]);

    const effective = getEffectiveSurahsAndStats(
      dataset.corpus,
      dataset.surahs,
      dataset.letterStats,
      profile,
      mushaf,
      dataset.macroStats
    );

    if (mushaf === 'kufi' && profile.id === BASELINE_STANDARD_PROFILE.id) {
      capturedKufiC1AlifCount = effective.surahs
        .filter(s => [2, 3, 4].includes(s.number))
        .reduce((sum, s) => sum + (s.letters.plainCounts['ا'] || 0), 0);
    }

    return React.createElement(SahabaLetterHeatmap, {
      surahs: effective.surahs,
      letterStats: effective.letterStats,
    });
  };

  try {
    // 1. Kufi + Baseline (whitespace)
    await act(async () => {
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
              React.createElement(HeatmapWrapper, {
                profile: BASELINE_STANDARD_PROFILE,
                mushaf: 'kufi',
              })
            )
          )
        )
      );
    });

    assert.ok(container.textContent.includes('كثافة / 100 ك'));
    assert.ok(container.textContent.includes('13,344 كلمة'));
    assert.ok(container.textContent.includes('9,709 كلمة'));
    const expectedBaseC1AlifDensity = Number(((capturedKufiC1AlifCount / 13344) * 100).toFixed(1));
    assert.ok(
      container.textContent.includes(String(expectedBaseC1AlifDensity)),
      `Baseline C1 Alif density (${expectedBaseC1AlifDensity}) must appear in heatmap`
    );

    // 2. Kufi + Morphological clitics -> denominator 13,928 & 9,974
    await act(async () => {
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
              React.createElement(HeatmapWrapper, {
                profile: morphProfile,
                mushaf: 'kufi',
              })
            )
          )
        )
      );
    });

    assert.ok(container.textContent.includes('كثافة / 100 وحدة'));
    assert.ok(container.textContent.includes('لكل 100 وحدة تحليلية'));
    assert.ok(container.textContent.includes('13,928 وحدة'));
    assert.ok(container.textContent.includes('9,974 وحدة'));
    const expectedMorphC1AlifDensity = Number(((capturedKufiC1AlifCount / 13928) * 100).toFixed(1));
    assert.notEqual(expectedMorphC1AlifDensity, expectedBaseC1AlifDensity);
    assert.ok(
      container.textContent.includes(String(expectedMorphC1AlifDensity)),
      `Morphological C1 Alif density (${expectedMorphC1AlifDensity}) must reflect 13,928 denominator`
    );

    // 3. Madani + Morphological clitics -> Mushaf switches cleanly and totals differ from Kufi
    await act(async () => {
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
              React.createElement(HeatmapWrapper, {
                profile: morphProfile,
                mushaf: 'madani',
              })
            )
          )
        )
      );
    });

    assert.ok(container.textContent.includes('ورش'), 'Active Mushaf indicator must update to ورش');
    assert.ok(
      !container.textContent.includes('13,928 وحدة'),
      'Madani Warsh cluster word totals must differ from Kufi Hafs 13,928'
    );

    // 4. Dotless standard -> 18 categories without phantom keys
    const dotlessProfile: StatisticalStandardProfile = {
      ...DOTLESS_CATEGORIES_PROFILE,
      id: 'test_dotless_heatmap',
      isBuiltIn: false,
    };
    dotlessProfile.hash = computeStatisticalProfileHash(dotlessProfile);
    await act(async () => {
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
              React.createElement(HeatmapWrapper, {
                profile: dotlessProfile,
                mushaf: 'kufi',
              })
            )
          )
        )
      );
    });

    assert.ok(container.textContent.includes('18 فئة'), 'Dotless standard must display 18 categories');
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});

test('4. LetterRankingModal separates orthographic words vs analytical units, clarifies letter denominator, and supports 18 & 29 category profiles', async () => {
  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const morphProfile = buildMorphologicalProfile();
  const dotlessProfile: StatisticalStandardProfile = {
    ...DOTLESS_CATEGORIES_PROFILE,
    id: 'test_dotless_modal',
    isBuiltIn: false,
  };
  dotlessProfile.hash = computeStatisticalProfileHash(dotlessProfile);
  const hamzaProfile: StatisticalStandardProfile = {
    ...HAMZA_BY_SEAT_PROFILE,
    id: 'test_hamza_modal',
    isBuiltIn: false,
  };
  hamzaProfile.hash = computeStatisticalProfileHash(hamzaProfile);

  const ModalWrapper: React.FC<{
    profile: StatisticalStandardProfile;
    letter: string;
  }> = ({ profile, letter }) => {
    const corpusCtx = useQuranCorpus();
    const stdCtx = useStatisticalStandards();
    React.useEffect(() => {
      stdCtx.saveCustomProfile(profile);
    }, [profile.id]);

    const effective = getEffectiveSurahsAndStats(
      corpusCtx.kufiDataset.corpus,
      corpusCtx.kufiDataset.surahs,
      corpusCtx.kufiDataset.letterStats,
      profile,
      'kufi',
      corpusCtx.kufiDataset.macroStats
    );
    const categories = getTerminalCategories(profile);
    const letters = categories.map(c => c.symbol);
    const letterNames: Record<string, string> = {};
    categories.forEach(c => {
      letterNames[c.symbol] = c.label;
    });

    return React.createElement(LetterRankingModal, {
      letter,
      onClose: () => {},
      surahs: effective.surahs,
      letters,
      letterNames,
      onSelectSurah: () => {},
      onSelectLetter: () => {},
    });
  };

  try {
    // 1. Morphological clitics (28 letters, 80,044 analytical vs 77,430 orthographic)
    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            OverlayProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(ModalWrapper, { profile: morphProfile, letter: 'ل' })
              )
            )
          )
        )
      );
    });

    const morphModalText = env.document.body.textContent;
    assert.ok(morphModalText.includes('28 فئة'), 'Must show dynamic 28 categories');
    assert.ok(morphModalText.includes('مقام النسبة'), 'Must clarify letter percentage denominator');
    assert.ok(morphModalText.includes('وحدة تحليلية'), 'Must show analytical units in surah rows');
    assert.ok(morphModalText.includes('كلمة إملائية'), 'Must separate orthographic words clearly');
    assert.ok(
      morphModalText.includes('80,044 وحدة تحليلية / 77,430 كلمة إملائية'),
      'Footer note must distinguish 80,044 analytical units from 77,430 orthographic words'
    );

    // 2. Dotless (18 categories, 321,373 letter units)
    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            OverlayProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(ModalWrapper, { profile: dotlessProfile, letter: 'ٮ' })
              )
            )
          )
        )
      );
    });

    const dotlessModalText = env.document.body.textContent;
    assert.ok(dotlessModalText.includes('18 فئة'), 'Dotless modal must show 18 categories');
    assert.ok(dotlessModalText.includes('321,373 وحدة حرفية'), 'Dotless modal must show 321,373 letter units denominator');

    // 3. Hamza by seat (29 categories, 325,754 letter units)
    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(
            OverlayProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(ModalWrapper, { profile: hamzaProfile, letter: 'ء' })
              )
            )
          )
        )
      );
    });

    const hamzaModalText = env.document.body.textContent;
    assert.ok(hamzaModalText.includes('29 فئة'), 'Hamza modal must show 29 categories');
    assert.ok(hamzaModalText.includes('325,754 وحدة حرفية'), 'Hamza modal must show 325,754 letter units denominator');
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});
