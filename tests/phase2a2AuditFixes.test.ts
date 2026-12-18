import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';

import {
  COMPARATOR_PALETTE,
  MAX_COMPARATOR_SURAHS,
  syncSurahColorMap,
  getSurahPalette,
  swapComparatorPair,
  applyBarPairUpdate,
  changeComparatorSurahAt,
  adjustBarPairOnRemove,
  resolveInitialSurahIds,
  buildLettersComparisonData,
} from '../src/utils/comparatorHelpers';
import { SurahComparator } from '../src/components/SurahComparator';
import { LetterComparisonBarChart } from '../src/components/LetterComparisonBarChart';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { formatSurahName } from '../src/utils/arabic';
import type { LetterStatsData, SurahData } from '../src/types';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const kufiSurahs = require(path.join(ROOT, 'src/data/surahs_fatihah.json')) as SurahData[];
const kufiLetterStats = require(path.join(ROOT, 'src/data/letterStats_fatihah.json')) as LetterStatsData;

function renderWithProviders(element: React.ReactElement): string {
  return renderToStaticMarkup(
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
            React.createElement(OverlayProvider, null, element)
          )
        )
      )
    )
  ).replace(/<!-- -->/g, '');
}

// =============================================================================
// 1. ATOMIC DUAL-SURAH UPDATES IN BAR CHART & COMPARATOR
// =============================================================================

test('Fix 1: swapComparatorPair & applyBarPairUpdate execute atomically with zero duplicate or dropped Surahs', () => {
  // Swapping [1, 112] -> [112, 1] atomically
  const swapped = swapComparatorPair([1, 112], 0, 1);
  assert.deepEqual(swapped, [112, 1]);
  assert.equal(new Set(swapped).size, 2);

  // Applying a preset pair (55, 56) over [1, 2] replaces both slots atomically
  const presetOverTwo = applyBarPairUpdate([1, 2], 0, 1, 55, 56);
  assert.deepEqual(presetOverTwo, [55, 56]);
  assert.equal(new Set(presetOverTwo).size, 2);

  // Applying preset pair when one or both Surahs already exist in other slots of a 7-surah list
  // Must NEVER create duplicate Surahs across slots
  const sevenIds = [40, 41, 42, 43, 44, 45, 46];
  const presetFromOtherSlots = applyBarPairUpdate(sevenIds, 0, 1, 44, 46);
  assert.equal(presetFromOtherSlots[0], 44);
  assert.equal(presetFromOtherSlots[1], 46);
  assert.equal(presetFromOtherSlots.length, 7);
  assert.equal(new Set(presetFromOtherSlots).size, 7, 'Must never duplicate any Surah ID');

  // Swapping non-adjacent indices inside a 5-surah bar pair [1, 3]
  const swappedBarPair = applyBarPairUpdate([1, 18, 36, 55, 112], 1, 3, 55, 18);
  assert.deepEqual(swappedBarPair, [1, 55, 36, 18, 112]);
  assert.equal(new Set(swappedBarPair).size, 5);

  // Rejecting invalid self-pair (same Surah in both A and B)
  assert.deepEqual(applyBarPairUpdate([1, 2], 0, 1, 5, 5), [1, 2]);

  // Single-slot change to a Surah already in another slot swaps cleanly instead of duplicating
  assert.deepEqual(changeComparatorSurahAt([1, 2, 3], 0, 3), [3, 2, 1]);
});

function installMinimalDom() {
  const keys = [
    'window', 'document', 'HTMLElement', 'HTMLIFrameElement', 'HTMLInputElement',
    'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLButtonElement', 'SVGElement',
    'Element', 'Node', 'NodeFilter', 'getComputedStyle', 'ResizeObserver', 'localStorage',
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
      return this.parentNode && this.parentNode.nodeType === 1 ? (this.parentNode as unknown as MockElement) : null;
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
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[idx + 1] : null;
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
    style: Record<string, any> = { setProperty() {}, getPropertyValue: () => '', removeProperty() {} };
    listeners = new Map<string, Set<Function>>();
    _value = '';
    _selected = false;
    defaultSelected = false;
    disabled = false;
    type = '';
    _classes = new Set<string>();
    clientWidth = 1400;
    clientHeight = 900;
    scrollWidth = 1400;
    scrollHeight = 1200;
    scrollTop = 0;
    offsetTop = 0;
    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }
    get id() { return this.attributes.get('id') || ''; }
    set id(v: string) { this.attributes.set('id', String(v)); }
    get classList() {
      const self = this;
      return {
        add(...names: string[]) { names.forEach(n => self._classes.add(n)); },
        remove(...names: string[]) { names.forEach(n => self._classes.delete(n)); },
        contains(n: string) { return self._classes.has(n); },
      };
    }
    get className() { return Array.from(this._classes).join(' '); }
    set className(v: string) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get value() { return this._value; }
    set value(v: string) { this._value = String(v ?? ''); }
    get selected() { return this._selected; }
    set selected(v: boolean) {
      const next = Boolean(v);
      this._selected = next;
      if (next && this.tagName === 'OPTION' && this.parentNode instanceof MockElement && this.parentNode.tagName === 'SELECT') {
        for (const opt of this.parentNode.options) if (opt !== this) opt._selected = false;
      }
    }
    get options(): MockElement[] {
      const out: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (ch instanceof MockElement) {
            if (ch.tagName === 'OPTION') out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }
    setAttribute(name: string, val: string) {
      this.attributes.set(name, String(val));
      if (name === 'value') this._value = String(val);
      if (name === 'class') this.className = String(val);
      if (name === 'disabled') this.disabled = val !== 'false';
      if (name === 'type') this.type = String(val);
    }
    getAttribute(name: string) { return this.attributes.get(name) ?? null; }
    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }
    addEventListener(t: string, fn: Function) {
      if (!this.listeners.has(t)) this.listeners.set(t, new Set());
      this.listeners.get(t)!.add(fn);
    }
    removeEventListener(t: string, fn: Function) { this.listeners.get(t)?.delete(fn); }
    dispatchEvent(evt: any) {
      const e = evt || {};
      e.target = this;
      e.preventDefault = e.preventDefault || (() => {});
      e.stopPropagation = e.stopPropagation || (() => { e.cancelBubble = true; });
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          e.currentTarget = cur;
          for (const fn of Array.from(cur.listeners.get(e.type) || [])) fn.call(cur, e);
        }
        if (e.cancelBubble || e.bubbles === false) break;
        cur = cur.parentNode;
      }
      return true;
    }
    getBoundingClientRect() { return { top: 0, left: 0, bottom: 100, right: 200, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
    querySelector(selector: string) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector: string): MockElement[] {
      const targetSel = selector.trim().split(/\s+/).pop() || '';
      const out: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (ch instanceof MockElement) {
            if (targetSel.startsWith('#') ? ch.id === targetSel.slice(1) : ch.tagName.toLowerCase() === targetSel.toLowerCase()) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }
    getElementsByClassName(cls: string) { return walkDom(this, el => el._classes?.has(cls.trim())); }
    getElementsByTagName(tag: string) { return walkDom(this, el => tag === '*' || el.tagName.toLowerCase() === tag.toLowerCase()); }
    getComputedTextLength() { return (this.textContent || '').length * 8; }
    getBBox() { return { x: 0, y: 0, width: 40, height: 16 }; }
  }

  class MockHTMLIFrameElement extends MockElement {}
  class MockHTMLInputElement extends MockElement { checked = false; defaultValue = ''; }
  class MockHTMLSelectElement extends MockElement {
    multiple = false;
    get value(): string {
      const sel = this.options.find(o => o.selected);
      if (sel) return sel.value;
      return this._value !== '' ? this._value : (this.options[0]?.value ?? '');
    }
    set value(v: string) {
      const str = String(v ?? '');
      this._value = str;
      for (const o of this.options) o._selected = o.value === str;
    }
    get selectedIndex(): number { return this.options.findIndex(o => o.selected); }
    set selectedIndex(idx: number) { this.options.forEach((o, i) => { o._selected = i === idx; }); }
  }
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
    createElementNS(_ns: string, tag: string) { return new MockElement(tag, doc); },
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
    getElementById(id: string) { return walkDom(doc.body, el => el.id === id)[0] || null; },
    querySelector(sel: string) { return doc.body.querySelector(sel); },
    querySelectorAll(sel: string) { return doc.body.querySelectorAll(sel); },
    getElementsByClassName(cls: string) { return doc.body.getElementsByClassName(cls); },
    getElementsByTagName(tag: string) { return doc.body.getElementsByTagName(tag); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);

  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };
  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    innerWidth: 1400,
    innerHeight: 900,
    scrollY: 0,
    scrollTo() {},
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: true, media: '', addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    getComputedStyle: () => ({
      direction: 'rtl',
      display: '',
      width: '200px',
      height: '100px',
      boxSizing: 'border-box',
      paddingLeft: '0px',
      paddingRight: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      getPropertyValue: () => ''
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

  class MockResizeObserver { observe() {} unobserve() {} disconnect() {} }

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
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).localStorage = mockLocalStorage;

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

function walkDom(root: any, pred: (el: any) => boolean): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (n && n.nodeType === 1 && pred(n)) out.push(n);
    for (const ch of n?.childNodes || []) walk(ch);
  };
  walk(root);
  return out;
}

function getReactProps(el: any): Record<string, any> | null {
  if (!el) return null;
  const k = Object.keys(el).find(key => key.startsWith('__reactProps$'));
  return k ? el[k] : null;
}

test('Fix 1: LetterComparisonBarChart routes swap & presets atomically via onPairChange without stale sequential overwrites', async () => {
  const barChartSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/LetterComparisonBarChart.tsx'),
    'utf-8'
  );

  // Bar chart must route swap & presets through handleSelectPair -> onPairChange
  assert.ok(barChartSrc.includes('onPairChange?: (surahA: number, surahB: number) => void;'));
  assert.ok(barChartSrc.includes('handleSelectPair(pair.a, pair.b)'));
  assert.ok(barChartSrc.includes('handleSelectPair(surahBNum, surahANum)'));
  // Ensure old double-update on PRESET_PAIRS is gone
  assert.equal(
    /handleUpdateA\(pair\.a\);\s*handleUpdateB\(pair\.b\);/.test(barChartSrc),
    false,
    'Preset pairs must not emit two separate closure-dependent updates'
  );

  // Behavioral test: SurahComparator passes live-ref-backed onPairChange handler to LetterComparisonBarChart
  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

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
                  React.createElement(SurahComparator, {
                    surahs: kufiSurahs,
                    letterStats: kufiLetterStats,
                    initialSurahIds: [1, 2, 3, 4],
                    onSelectSurah: () => {},
                  })
                )
              )
            )
          )
        )
      );
    });

    const getSelectedIds = () =>
      walkDom(container, el => el.tagName === 'SELECT' && String(el.id).startsWith('select-comparator-surah-'))
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(el => Number(el.value));

    assert.deepEqual(getSelectedIds(), [1, 2, 3, 4]);

    // Open "تباين وتكرار الحروف" -> "مخطط الأعمدة المقارن"
    const lettersTab = walkDom(container, el => el.tagName === 'BUTTON' && el.textContent.includes('تباين وتكرار الحروف'))[0];
    assert.ok(lettersTab);
    await act(async () => {
      lettersTab.dispatchEvent({ type: 'click', bubbles: true });
    });

    const barChartTab = walkDom(container, el => el.tagName === 'BUTTON' && el.textContent.includes('مخطط الأعمدة المقارن'))[0];
    assert.ok(barChartTab);
    await act(async () => {
      barChartTab.dispatchEvent({ type: 'click', bubbles: true });
    });

    // Capture a preset button's onClick handler from initial render (when barPairIndices=[0,1] and selectedIds=[1,2,3,4])
    const presetBtn = walkDom(container, el => el.tagName === 'BUTTON' && el.textContent.includes('الرحمن vs الواقعة'))[0];
    assert.ok(presetBtn, 'Expected preset pair button inside embedded LetterComparisonBarChart');
    const capturedPresetHandlerFromOldRender = getReactProps(presetBtn)?.onClick;
    assert.equal(typeof capturedPresetHandlerFromOldRender, 'function');

    // Mutate BOTH selectedIdsRef (remove slot 0 -> [2, 3, 4]) and barPairIndicesRef (set slots to [1, 2] -> Surahs [3, 4])
    const firstRemoveBtn = walkDom(
      container,
      el => el.tagName === 'BUTTON' && el.getAttribute('title') === 'إزالة هذه السورة من المقارنة'
    )[0];
    assert.ok(firstRemoveBtn);
    await act(async () => {
      firstRemoveBtn.dispatchEvent({ type: 'click', bubbles: true });
    });
    assert.deepEqual(getSelectedIds(), [2, 3, 4]);

    const barSelectA = walkDom(
      container,
      el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'السورة الأولى في مخطط الأعمدة'
    )[0];
    const barSelectB = walkDom(
      container,
      el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'السورة الثانية في مخطط الأعمدة'
    )[0];
    assert.ok(barSelectA && barSelectB);

    await act(async () => {
      getReactProps(barSelectA)?.onChange?.({ target: { value: '1' } });
      getReactProps(barSelectB)?.onChange?.({ target: { value: '2' } });
    });
    assert.equal(barSelectA.value, '1');
    assert.equal(barSelectB.value, '2');

    // Fire the previously captured handler from render #1:
    // Must read live barPairIndicesRef [1, 2] and selectedIdsRef [2, 3, 4] -> [2, 55, 56] (NOT [55, 56, 3, 4] or [55, 56, 4])
    await act(async () => {
      capturedPresetHandlerFromOldRender();
    });
    assert.deepEqual(
      getSelectedIds(),
      [2, 55, 56],
      'Captured onPairChange handler must read live barPairIndicesRef [1, 2] and selectedIdsRef [2, 3, 4]'
    );

    // Swap via UI button on active pair [1, 2] -> [2, 56, 55] atomically with zero duplicates/drops
    const swapBtn = walkDom(
      container,
      el => el.tagName === 'BUTTON' && (el.getAttribute('title') || '').includes('تبديل')
    )[0];
    assert.ok(swapBtn);
    await act(async () => {
      swapBtn.dispatchEvent({ type: 'click', bubbles: true });
    });
    assert.deepEqual(getSelectedIds(), [2, 56, 55]);
  } catch (err: any) {
    if (err?.errors && Array.isArray(err.errors)) {
      throw new Error('AggregateError: ' + err.errors.map((e: any) => e?.stack || String(e)).join('\n---\n'));
    }
    throw err;
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }

  // Verify rendering LetterComparisonBarChart recalculates table & KPI metrics cleanly for different pairs
  const htmlAlFatihahIkhlas = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 1,
      surahBNum: 112,
      hideSurahSelectors: true,
    })
  );
  const htmlSwappedIkhlasFatihah = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 112,
      surahBNum: 1,
      hideSurahSelectors: true,
    })
  );

  const fatihahName = formatSurahName(kufiSurahs[0].name);
  const ikhlasName = formatSurahName(kufiSurahs[111].name);
  assert.ok(htmlAlFatihahIkhlas.includes(`(أ) ${fatihahName} (#1)`));
  assert.ok(htmlAlFatihahIkhlas.includes(`(ب) ${ikhlasName} (#112)`));
  assert.ok(htmlSwappedIkhlasFatihah.includes(`(أ) ${ikhlasName} (#112)`));
  assert.ok(htmlSwappedIkhlasFatihah.includes(`(ب) ${fatihahName} (#1)`));
});

// =============================================================================
// 2. IDENTITY-BOUND 7-SURAH COLOR PALETTE + BAR CHART SYNCHRONIZATION
// =============================================================================

test('Fix 2: 7 Surahs preserve identity-bound palette colors after middle deletion and reordering without collisions', () => {
  const hawameem = [40, 41, 42, 43, 44, 45, 46];
  const initialMap = syncSurahColorMap(hawameem, {});

  // All 7 get distinct palette indices 0..6
  assert.equal(Object.keys(initialMap).length, 7);
  assert.equal(new Set(Object.values(initialMap)).size, 7);
  const color43Before = getSurahPalette(43, initialMap).id;
  const color46Before = getSurahPalette(46, initialMap).id;
  const color40Before = getSurahPalette(40, initialMap).id;
  const color41Before = getSurahPalette(41, initialMap).id;

  // Delete middle surah (42)
  const afterDelete = hawameem.filter(id => id !== 42);
  const mapAfterDelete = syncSurahColorMap(afterDelete, initialMap);

  assert.equal(getSurahPalette(43, mapAfterDelete).id, color43Before, 'Surah 43 must keep its exact palette color after deleting earlier surah 42');
  assert.equal(getSurahPalette(46, mapAfterDelete).id, color46Before, 'Surah 46 must keep its exact palette color after deleting earlier surah 42');

  // Reorder / swap slots [0] and [5] ([40..46] -> [46, 41, 43, 44, 45, 40])
  const afterSwap = swapComparatorPair(afterDelete, 0, 5);
  const mapAfterSwap = syncSurahColorMap(afterSwap, mapAfterDelete);
  assert.equal(getSurahPalette(40, mapAfterSwap).id, color40Before, 'Surah 40 keeps its identity color after swap');
  assert.equal(getSurahPalette(46, mapAfterSwap).id, color46Before, 'Surah 46 keeps its identity color after swap');
  assert.equal(getSurahPalette(41, mapAfterSwap).id, color41Before, 'Surah 41 keeps its identity color after swap');

  // Add a new 7th Surah (114): gets the freed color slot without shifting any existing 6 Surahs
  const afterReAdd = [...afterSwap, 114];
  const mapAfterReAdd = syncSurahColorMap(afterReAdd, mapAfterSwap);
  assert.equal(new Set(afterReAdd.map(id => getSurahPalette(id, mapAfterReAdd).id)).size, 7);
  assert.equal(getSurahPalette(43, mapAfterReAdd).id, color43Before);
  assert.equal(getSurahPalette(114, mapAfterReAdd).id, getSurahPalette(42, initialMap).id);

  // Bar pair indices remain valid & track remaining Surahs when removing an earlier index
  assert.deepEqual(adjustBarPairOnRemove([1, 5], 2, 6), [1, 4]);
  assert.deepEqual(adjustBarPairOnRemove([0, 2], 2, 5), [0, 1]);
});

test('Fix 2: Embedded LetterComparisonBarChart reflects exact assigned paletteA & paletteB while standalone preserves defaults', () => {
  const customPalA = COMPARATOR_PALETTE[2]; // sage (#426152 / #5B7B6B)
  const customPalB = COMPARATOR_PALETTE[6]; // plum (#5C3857 / #734B6D)

  const embeddedHtml = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 18,
      surahBNum: 55,
      paletteA: customPalA,
      paletteB: customPalB,
      hideSurahSelectors: true,
    })
  );

  // Assigned sage & plum classes must appear on banner badges, KPIs, legend, and table
  assert.ok(embeddedHtml.includes(customPalA.dot), 'Embedded bar chart must use paletteA dot class');
  assert.ok(embeddedHtml.includes(customPalB.dot), 'Embedded bar chart must use paletteB dot class');
  assert.ok(embeddedHtml.includes(customPalA.textLight), 'Embedded bar chart must use paletteA text class');
  assert.ok(embeddedHtml.includes(customPalB.textLight), 'Embedded bar chart must use paletteB text class');
  assert.ok(embeddedHtml.includes(customPalA.bgBadgeLight), 'Embedded bar chart must use paletteA badge class');
  assert.ok(embeddedHtml.includes(customPalB.bgBadgeLight), 'Embedded bar chart must use paletteB badge class');

  // Standalone usage without palette props defaults cleanly to COMPARATOR_PALETTE[0] & [1] (teal & gold)
  const standaloneHtml = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
    })
  );
  assert.ok(standaloneHtml.includes(COMPARATOR_PALETTE[0].dot));
  assert.ok(standaloneHtml.includes(COMPARATOR_PALETTE[1].dot));
  assert.equal(standaloneHtml.includes(customPalB.dot), false);
});

// =============================================================================
// 3. EXPLICIT COMPARATOR RESET ACTION
// =============================================================================

test('Fix 3: Comparator exposes an explicit reset action that restores initial selection without altering external state', () => {
  const html = renderWithProviders(
    React.createElement(SurahComparator, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      initialSurahIds: [40, 41, 42, 43, 44, 45, 46],
      onSelectSurah: () => {},
    })
  );

  assert.ok(html.includes('id="comparator-reset-button"'), 'Explicit comparator reset button must render');
  assert.ok(html.includes('إعادة ضبط المقارنة'), 'Comparator reset button must have clear Arabic label');
  assert.equal(MAX_COMPARATOR_SURAHS, 7);

  // Verify resolveInitialSurahIds returns default [1, 2] or capped initialSurahIds
  assert.deepEqual(resolveInitialSurahIds(undefined, 1, 2), [1, 2]);
  assert.deepEqual(resolveInitialSurahIds([40, 41, 42, 43, 44, 45, 46, 47]), [40, 41, 42, 43, 44, 45, 46]);

  // Verify SurahComparator reset handler clears comparator state only and never touches Mushaf or StatisticalStandard
  const comparatorSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/SurahComparator.tsx'),
    'utf-8'
  );
  const resetMatch = comparatorSrc.match(/const handleResetComparator = \(\) => \{[\s\S]*?\n  \};/);
  assert.ok(resetMatch, 'handleResetComparator must exist in SurahComparator.tsx');
  const resetBody = resetMatch[0];
  assert.ok(resetBody.includes('setSelectedIds(initialList)'));
  assert.ok(resetBody.includes('setSurahColorMap(syncSurahColorMap(initialList, {}))'));
  assert.ok(resetBody.includes('setBarPairIndices([0, 1])'));
  assert.equal(resetBody.includes('setActiveMushaf'), false, 'Comparator reset must not mutate activeMushaf');
  assert.equal(resetBody.includes('setActiveProfileId'), false, 'Comparator reset must not mutate statistical standard');
  assert.equal(resetBody.includes('setLexicalOptions'), false, 'Comparator reset must not override independent lexical filters');
});

// =============================================================================
// 4. USEMEMO DEPENDENCY COMPLETENESS (activeLetters IN lettersComparisonData)
// =============================================================================

test('Fix 4: lettersComparisonData useMemo includes activeLetters and recomputes when alphabet changes', () => {
  const comparatorSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/SurahComparator.tsx'),
    'utf-8'
  );
  assert.ok(
    /buildLettersComparisonData\([\s\S]*?\}, \[selectedSurahs, activeLetters, sortOption, letterSearch\]\)/.test(
      comparatorSrc
    ),
    'lettersComparisonData useMemo dependency array must include activeLetters'
  );

  // Behavioral check: changing activeLetters from 28 letters to 29 letters (adding standalone hamza 'ء') updates rows
  const selected = [kufiSurahs[0], kufiSurahs[111]];
  const letters28 = kufiLetterStats.letters;
  const letters29 = [...letters28, 'ء'];

  const rows28 = buildLettersComparisonData({
    activeLetters: letters28,
    selectedSurahs: selected,
    sortOption: 'alphabet',
    letterSearch: '',
  });
  const rows29 = buildLettersComparisonData({
    activeLetters: letters29,
    selectedSurahs: selected,
    sortOption: 'alphabet',
    letterSearch: '',
  });

  assert.equal(rows28.length, letters28.length);
  assert.equal(rows29.length, letters28.length + 1);
  assert.equal(rows29.some(r => r.letter === 'ء'), true);
});
