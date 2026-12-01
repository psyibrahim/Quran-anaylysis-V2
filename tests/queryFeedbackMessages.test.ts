import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import kufiLetterStatsRaw from '../src/data/letterStats_fatihah.json';
import type { LetterStatsData, SurahData } from '../src/types';

import { parseSearchQuery } from '../src/search/queryParser';
import {
  DEFAULT_CONSERVATIVE_POLICY,
  getSharedOrthographicRepository,
} from '../src/labs/wordFrequencies';
import { TopWordsRankingCard } from '../src/labs/wordFrequencies/components/TopWordsRankingCard';
import { SahabaClustersView } from '../src/components/SahabaClustersView';
import { VerseEndingsLab } from '../src/components/VerseEndingsLab';
import { SurahGoldenRatioScatterPlot } from '../src/components/SurahGoldenRatioScatterPlot';

import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';

const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];
const kufiLetterStats = kufiLetterStatsRaw as unknown as LetterStatsData;

function installDomShim() {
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
      const parts = selector.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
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
  }

  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => storageMap.set(k, String(v)),
    removeItem: (k: string) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  class MockEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    constructor(type: string, opts?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(opts?.bubbles);
      this.cancelable = Boolean(opts?.cancelable);
    }
  }

  const doc = new MockDocument() as MockDocument & { defaultView: any; activeElement: MockElement | null };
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
  (globalThis as any).Node = MockNode;
  (globalThis as any).Element = MockElement;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Event = MockEvent;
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
      if (n instanceof MockElement && pred(n)) res.push(n);
      n.childNodes.forEach(visit);
    };
    visit(root);
    return res;
  }

  function getReactProps(el: MockElement): Record<string, any> {
    const key = Object.keys(el).find(k => k.startsWith('__reactProps$'));
    return key ? (el as any)[key] : {};
  }

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    });
  }

  async function setInputValue(el: MockElement, nextVal: string) {
    await act(async () => {
      el.value = nextVal;
      const props = getReactProps(el);
      if (typeof props.onChange === 'function') {
        props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
      } else {
        el.dispatchEvent(new MockEvent('input', { bubbles: true, cancelable: true }));
        el.dispatchEvent(new MockEvent('change', { bubbles: true, cancelable: true }));
      }
    });
  }

  async function submitForm(formEl: MockElement) {
    await act(async () => {
      const props = getReactProps(formEl);
      if (typeof props.onSubmit === 'function') {
        props.onSubmit({ target: formEl, currentTarget: formEl, preventDefault() {}, stopPropagation() {} });
      } else {
        formEl.dispatchEvent(new MockEvent('submit', { bubbles: true, cancelable: true }));
      }
    });
  }

  const cleanup = () => {
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
    Object.assign(globalThis, saved);
  };

  return { document: doc, findElements, clickElement, setInputValue, submitForm, cleanup };
}

function wrapWithProviders(node: React.ReactElement) {
  return React.createElement(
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
          React.createElement(OverlayProvider, null, node)
        )
      )
    )
  );
}

describe('Unified search query feedback messages across target components', () => {
  const invalidParsed = parseSearchQuery('البقرة /');
  assert.strictEqual(invalidParsed.kind, 'invalid');
  const expectedInvalidError = invalidParsed.error!;

  test('1. TopWordsRankingCard handles empty, valid-hit, valid-empty, and invalid queries properly', async () => {
    const env = installDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container as any);
    const repo = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

    try {
      await act(async () => {
        root.render(
          wrapWithProviders(
            React.createElement(TopWordsRankingCard, {
              riwayah: 'hafs',
              level: 'orthographic',
              activeRepository: repo,
              topWordsLimit: 20,
              onChangeTopWordsLimit: () => {},
              onInspectWord: () => {},
            })
          )
        );
      });

      const builderBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('دمج مخصص')
      )[0];
      assert.ok(builderBtn, 'Expected builder toggle button');
      await env.clickElement(builderBtn);

      const input = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('placeholder') === 'ابحث عن صيغ لإضافتها...'
      )[0];
      const form = env.findElements(container, el => el.tagName === 'FORM')[0];
      assert.ok(input && form, 'Expected form & search input in builder panel');

      // Empty state: no invalid error, no empty-results notice
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      // Valid query with results
      await env.setInputValue(input, 'الله');
      await env.submitForm(form);
      assert.ok(container.textContent.includes('النتائج ('), 'Valid query should show results count');
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      // Valid query with no results
      await env.setInputValue(input, 'كلمةغيرموجودة999');
      await env.submitForm(form);
      assert.ok(
        container.textContent.includes('لا توجد نتائج مطابقة'),
        'Valid zero-result query must display لا توجد نتائج مطابقة'
      );
      assert.ok(!container.textContent.includes(expectedInvalidError));

      // Invalid query
      await env.setInputValue(input, 'الله /');
      await env.submitForm(form);
      assert.ok(
        container.textContent.includes(expectedInvalidError),
        'Invalid query must display parser error message'
      );
      assert.ok(!container.textContent.includes('النتائج (0)'), 'Invalid query must not show النتائج (0)');
      assert.ok(
        !container.textContent.includes('لا توجد نتائج مطابقة'),
        'Invalid query must not falsely report لا توجد نتائج مطابقة'
      );

      // Clearing search input clears submitted feedback cleanly
      await env.setInputValue(input, '');
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await act(async () => {
        root.unmount();
      });
    } finally {
      env.cleanup();
    }
  });

  test('2. SahabaClustersView drawer handles empty, valid-hit, valid-empty, and invalid queries properly', async () => {
    const env = installDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container as any);

    try {
      await act(async () => {
        root.render(
          wrapWithProviders(
            React.createElement(SahabaClustersView, {
              surahs: kufiSurahs,
              letterStats: kufiLetterStats,
              onSelectSurah: () => {},
            })
          )
        );
      });

      const openDrawerBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes(`السور (${kufiSurahs.length})`)
      )[0];
      assert.ok(openDrawerBtn, 'Expected surahs drawer button');
      await env.clickElement(openDrawerBtn);

      const input = env.findElements(
        env.document.body,
        el => el.tagName === 'INPUT' && el.getAttribute('placeholder') === 'ابحث باسم السورة أو رقمها...'
      )[0];
      assert.ok(input, 'Expected drawer search input');

      // Empty state
      assert.ok(!env.document.body.textContent.includes(expectedInvalidError));
      assert.ok(!env.document.body.textContent.includes('لا توجد نتائج مطابقة'));

      // Valid query with results
      await env.setInputValue(input, 'الفاتحة');
      assert.ok(env.document.body.textContent.includes('الفاتحة'));
      assert.ok(!env.document.body.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!env.document.body.textContent.includes(expectedInvalidError));

      // Valid query with no results
      await env.setInputValue(input, 'سورةغيرموجودة999');
      assert.ok(env.document.body.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!env.document.body.textContent.includes(expectedInvalidError));

      // Invalid query
      await env.setInputValue(input, 'الفاتحة /');
      assert.ok(env.document.body.textContent.includes(expectedInvalidError));
      assert.ok(
        !env.document.body.textContent.includes('لا توجد نتائج مطابقة'),
        'Invalid query must not show لا توجد نتائج مطابقة'
      );

      // Clearing back to empty
      await env.setInputValue(input, '');
      assert.ok(!env.document.body.textContent.includes(expectedInvalidError));
      assert.ok(!env.document.body.textContent.includes('لا توجد نتائج مطابقة'));

      await act(async () => {
        root.unmount();
      });
    } finally {
      env.cleanup();
    }
  });

  test('3. VerseEndingsLab (Ribbon, Corpus, and Atlas) handles empty, valid-hit, valid-empty, and invalid queries properly', async () => {
    const env = installDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container as any);

    try {
      await act(async () => {
        root.render(wrapWithProviders(React.createElement(VerseEndingsLab, {})));
      });

      // --- Part A: Ribbon ---
      const ribbonInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'تصفية آيات السورة'
      )[0];
      assert.ok(ribbonInput, 'Expected ribbon search input');

      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(ribbonInput, 'العالمين');
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(ribbonInput, 'آيةغيرموجودة999');
      assert.ok(container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(ribbonInput, 'العالمين /');
      assert.ok(container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(ribbonInput, '');
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      // --- Part B: Corpus Index ---
      const corpusTabBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('فهرس المصحف الشامل')
      )[0];
      assert.ok(corpusTabBtn, 'Expected corpus-index tab button');
      await env.clickElement(corpusTabBtn);

      const corpusInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'بحث في فهرس المصحف الشامل'
      )[0];
      assert.ok(corpusInput, 'Expected corpus search input');

      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(corpusInput, 'ون');
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(corpusInput, 'نمطغيرموجود999');
      assert.ok(container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(corpusInput, 'ون /');
      assert.ok(container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(corpusInput, '');
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      // --- Part C: 114 Surahs Atlas ---
      const atlasTabBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('أطلس فواصل السور الـ 114')
      )[0];
      assert.ok(atlasTabBtn, 'Expected atlas tab button');
      await env.clickElement(atlasTabBtn);

      const atlasInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'بحث في أطلس السور'
      )[0];
      assert.ok(atlasInput, 'Expected atlas search input');

      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(atlasInput, 'البقرة');
      assert.ok(container.textContent.includes('1 سورة'));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(atlasInput, 'سورةغيرموجودة999');
      assert.ok(container.textContent.includes('0 سورة'));
      assert.ok(container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      await env.setInputValue(atlasInput, 'البقرة /');
      assert.ok(container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await env.setInputValue(atlasInput, '');
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await act(async () => {
        root.unmount();
      });
    } finally {
      env.cleanup();
    }
  });

  test('4. SurahGoldenRatioScatterPlot handles empty, valid-hit, valid-empty, and invalid queries properly', async () => {
    const env = installDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container as any);

    try {
      await act(async () => {
        root.render(
          wrapWithProviders(
            React.createElement(SurahGoldenRatioScatterPlot, {
              surahs: kufiSurahs,
              selectedSurahNumber: 1,
              onSelectSurah: () => {},
              isDark: false,
            })
          )
        );
      });

      const input = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('placeholder') === 'ابحث باسم السورة أو رقمها...'
      )[0];
      assert.ok(input, 'Expected scatter plot search input');

      // Empty state
      assert.ok(container.textContent.includes('114 من 114 سورة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      // Valid query with results
      await env.setInputValue(input, 'البقرة');
      assert.ok(container.textContent.includes('1 من 114 سورة'));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      // Valid query with no results
      await env.setInputValue(input, 'سورةغيرموجودة999');
      assert.ok(container.textContent.includes('0 من 114 سورة'));
      assert.ok(container.textContent.includes('لا توجد نتائج مطابقة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));

      // Invalid query
      await env.setInputValue(input, 'البقرة /');
      assert.ok(container.textContent.includes('0 من 114 سورة'));
      assert.ok(container.textContent.includes(expectedInvalidError));
      assert.ok(
        !container.textContent.includes('لا توجد نتائج مطابقة'),
        'Invalid query must not show لا توجد نتائج مطابقة'
      );

      // Clearing back to empty
      await env.setInputValue(input, '');
      assert.ok(container.textContent.includes('114 من 114 سورة'));
      assert.ok(!container.textContent.includes(expectedInvalidError));
      assert.ok(!container.textContent.includes('لا توجد نتائج مطابقة'));

      await act(async () => {
        root.unmount();
      });
    } finally {
      env.cleanup();
    }
  });
});
