import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import surahsFatihah from '../src/data/surahs_fatihah.json';
import { SurahData } from '../src/types';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { SurahDetailModal } from '../src/components/SurahDetailModal';

function installMinimalDomShim() {
  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    localStorage: (globalThis as any).localStorage,
  };

  class MockNode {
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
      if (val) {
        const txt = new MockNode(3, '#text');
        txt.nodeValue = String(val);
        txt.ownerDocument = this.ownerDocument;
        this.appendChild(txt);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {};
    listeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    clientWidth = 800;
    clientHeight = 600;
    scrollWidth = 800;
    scrollHeight = 600;
    value = '';
    selected = false;

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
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

    get classList() {
      const self = this;
      return {
        add(...names: string[]) {
          names.forEach(n => self._classes.add(n));
        },
        remove(...names: string[]) {
          names.forEach(n => self._classes.delete(n));
        },
        contains(n: string) {
          return self._classes.has(n);
        }
      };
    }

    get className() {
      return Array.from(this._classes).join(' ');
    }

    set className(val: string) {
      this._classes = new Set(String(val || '').split(/\s+/).filter(Boolean));
    }

    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'class') this.className = value;
      if (name === 'value') this.value = String(value);
    }

    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
    }

    addEventListener(type: string, fn: Function) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(fn);
    }

    removeEventListener(type: string, fn: Function) {
      this.listeners.get(type)?.delete(fn);
    }

    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 100, right: 200, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) };
    }

    getClientRects() {
      return [this.getBoundingClientRect()];
    }

    scrollBy() {}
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
  }

  const windowListeners = new Map<string, Set<Function>>();
  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    createElement(tag: string) {
      return new MockElement(tag, doc);
    },
    createElementNS(_ns: string, tag: string) {
      return new MockElement(tag, doc);
    },
    createTextNode(text: string) {
      const node = new MockNode(3, '#text');
      node.nodeValue = String(text);
      node.ownerDocument = doc;
      return node;
    },
    createComment(text: string) {
      const node = new MockNode(8, '#comment');
      node.nodeValue = String(text);
      node.ownerDocument = doc;
      return node;
    },
    getElementById() {
      return null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
  };

  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);
  doc.defaultView = null;

  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };

  class MockHTMLIFrameElement extends MockElement {}

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    addEventListener(type: string, fn: Function) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) {
      windowListeners.get(type)?.delete(fn);
    },
    getComputedStyle: () => ({
      direction: 'rtl',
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
  };
  doc.defaultView = mockWindow;

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockHTMLIFrameElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).localStorage = mockLocalStorage;

  return () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) {
        delete (globalThis as any)[k];
      } else {
        (globalThis as any)[k] = v;
      }
    }
    delete (globalThis as any).HTMLIFrameElement;
  };
}

describe('SurahDetailModal React Hooks Ordering & Null Transition', () => {
  test('transitions surah from valid -> null -> valid -> null -> valid on the same mounted instance without hook errors', async () => {
    const restoreDom = installMinimalDomShim();
    const consoleErrors: string[] = [];
    const origConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(a => String(a)).join(' '));
    };

    const allSurahs = surahsFatihah as unknown as SurahData[];
    const surah1 = allSurahs[0];
    const surah2 = allSurahs[1];
    assert.ok(surah1 && surah2, 'Expected valid surah fixtures from surahs_fatihah.json');

    const container = (globalThis as any).document.createElement('div');
    const root = createRoot(container);

    const renderWithSurah = (surah: SurahData | null) => {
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
                React.createElement(SurahDetailModal, {
                  surah,
                  allSurahs,
                  onCompareWith: () => {},
                  onSelectSurah: () => {},
                  onClose: () => {},
                })
              )
            )
          )
        );
      });
    };

    try {
      // 1. Valid surah -> renders full modal content
      renderWithSurah(surah1);
      assert.ok(
        container.textContent.includes(surah1.englishName),
        'Modal should render surah details when surah is valid'
      );

      // 2. Transition valid -> null (previously threw "Rendered fewer hooks than expected")
      renderWithSurah(null);
      assert.equal(container.textContent, '', 'Modal should render empty output when surah is null');

      // 3. Transition null -> valid (different surah; previously risked hook count mismatch)
      renderWithSurah(surah2);
      assert.ok(
        container.textContent.includes(surah2.englishName),
        'Modal should render new surah details after null -> valid transition'
      );

      // 4. Repeat valid -> null -> valid cycle
      renderWithSurah(null);
      assert.equal(container.textContent, '');
      renderWithSurah(surah1);
      assert.ok(container.textContent.includes(surah1.englishName));

      // Verify zero React hook ordering / count warnings in console.error
      const hookErrors = consoleErrors.filter(
        msg => /hook/i.test(msg) || /Rendered (fewer|more) hooks/i.test(msg)
      );
      assert.deepEqual(hookErrors, [], `Unexpected React hook errors: ${hookErrors.join('\n')}`);
    } finally {
      flushSync(() => {
        root.unmount();
      });
      await new Promise(resolve => setTimeout(resolve, 25));
      console.error = origConsoleError;
      restoreDom();
    }
  });

  test('transitions surah from initial null -> valid -> null on the same mounted instance without hook errors', async () => {
    const restoreDom = installMinimalDomShim();
    const consoleErrors: string[] = [];
    const origConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(a => String(a)).join(' '));
    };

    const allSurahs = surahsFatihah as unknown as SurahData[];
    const surah1 = allSurahs[0];
    const container = (globalThis as any).document.createElement('div');
    const root = createRoot(container);

    const renderWithSurah = (surah: SurahData | null) => {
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
                React.createElement(SurahDetailModal, {
                  surah,
                  allSurahs,
                  onCompareWith: () => {},
                  onSelectSurah: () => {},
                  onClose: () => {},
                })
              )
            )
          )
        );
      });
    };

    try {
      renderWithSurah(null);
      assert.equal(container.textContent, '');

      renderWithSurah(surah1);
      assert.ok(container.textContent.includes(surah1.englishName));

      renderWithSurah(null);
      assert.equal(container.textContent, '');

      const hookErrors = consoleErrors.filter(
        msg => /hook/i.test(msg) || /Rendered (fewer|more) hooks/i.test(msg)
      );
      assert.deepEqual(hookErrors, [], `Unexpected React hook errors: ${hookErrors.join('\n')}`);
    } finally {
      flushSync(() => {
        root.unmount();
      });
      await new Promise(resolve => setTimeout(resolve, 25));
      console.error = origConsoleError;
      restoreDom();
    }
  });
});
