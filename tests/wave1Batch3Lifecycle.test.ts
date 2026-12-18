import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import { SurahData } from '../src/types';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { MushafComparisonLab } from '../src/components/MushafComparisonLab';
import { WordComparatorLab } from '../src/components/WordComparatorLab';
import { QuranReader } from '../src/components/QuranReader';
import { SurahComparator } from '../src/components/SurahComparator';
import { formatSurahName } from '../src/utils/arabic';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

interface ScheduledTimer {
  id: number;
  fn: (...args: any[]) => void;
  delay: number;
  fireAt: number;
  args: any[];
  cleared: boolean;
}

function installBehavioralTestEnv() {
  const saved: Record<string, any> = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLIFrameElement: (globalThis as any).HTMLIFrameElement,
    HTMLInputElement: (globalThis as any).HTMLInputElement,
    HTMLSelectElement: (globalThis as any).HTMLSelectElement,
    HTMLTextAreaElement: (globalThis as any).HTMLTextAreaElement,
    HTMLButtonElement: (globalThis as any).HTMLButtonElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    NodeFilter: (globalThis as any).NodeFilter,
    Event: (globalThis as any).Event,
    CustomEvent: (globalThis as any).CustomEvent,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    localStorage: (globalThis as any).localStorage,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    navigator: (globalThis as any).navigator,
  };

  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;

  // Controllable virtual clock + timer tracker
  let nowMs = 0;
  let nextTimerId = 1;
  const timers = new Map<number, ScheduledTimer>();
  let totalTimersCleared = 0;

  const fakeSetTimeout = ((fn: (...args: any[]) => void, delay = 0, ...args: any[]) => {
    const id = nextTimerId++;
    const normalizedDelay = typeof delay === 'number' && delay >= 0 ? delay : 0;
    timers.set(id, {
      id,
      fn,
      delay: normalizedDelay,
      fireAt: nowMs + normalizedDelay,
      args,
      cleared: false,
    });
    return id as unknown as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;

  const fakeClearTimeout = ((id: any) => {
    const entry = timers.get(Number(id));
    if (entry && !entry.cleared) {
      entry.cleared = true;
      timers.delete(Number(id));
      totalTimersCleared++;
    }
  }) as typeof clearTimeout;

  let nextRafId = 1;
  const rafQueue = new Map<number, FrameRequestCallback>();
  const fakeRaf = (cb: FrameRequestCallback) => {
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };
  const fakeCancelRaf = (id: number) => {
    rafQueue.delete(id);
  };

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
        const txt = new MockNode(3, '#text');
        txt.nodeValue = String(val);
        txt.ownerDocument = this.ownerDocument;
        this.appendChild(txt);
      }
    }
  }

  class MockStyle {
    private props = new Map<string, string>();
    display = '';
    overflow = '';
    zoom = '';
    width = '';
    height = '';
    top = '';
    left = '';
    right = '';

    setProperty(name: string, val: string) {
      this.props.set(name, String(val));
      if (name === 'display') this.display = String(val);
    }

    getPropertyValue(name: string) {
      if (name === 'display' && this.display) return this.display;
      return this.props.get(name) ?? '';
    }

    removeProperty(name: string) {
      this.props.delete(name);
      if (name === 'display') this.display = '';
    }
  }

  type ListenerEntry = { fn: Function; capture: boolean };

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style = new MockStyle();
    captureListeners = new Map<string, Set<Function>>();
    bubbleListeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    _value = '';
    _selected = false;
    defaultSelected = false;
    clientWidth = 1400;
    clientHeight = 900;
    scrollWidth = 1400;
    scrollHeight = 1200;
    scrollTop = 0;
    offsetTop = 0;
    disabled = false;
    type = '';

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }

    get selected(): boolean {
      return this._selected;
    }

    set selected(val: boolean) {
      const next = Boolean(val);
      this._selected = next;
      if (next && this.tagName === 'OPTION' && this.parentNode instanceof MockElement && this.parentNode.tagName === 'SELECT' && !(this.parentNode as any).multiple) {
        for (const opt of this.parentNode.options) {
          if (opt !== this) opt._selected = false;
        }
      }
    }

    get value(): string {
      return this._value;
    }

    set value(v: string) {
      this._value = String(v ?? '');
    }

    get id(): string {
      return this.attributes.get('id') || '';
    }

    set id(val: string) {
      this.attributes.set('id', String(val));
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
        add(...names: string[]) { names.forEach(n => self._classes.add(n)); },
        remove(...names: string[]) { names.forEach(n => self._classes.delete(n)); },
        contains(n: string) { return self._classes.has(n); },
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
      if (name === 'value') this._value = String(value);
      if (name === 'disabled') this.disabled = value !== 'false';
      if (name === 'type') this.type = String(value);
    }

    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }

    addEventListener(type: string, fn: Function, options?: boolean | AddEventListenerOptions) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const map = capture ? this.captureListeners : this.bubbleListeners;
      if (!map.has(type)) map.set(type, new Set());
      map.get(type)!.add(fn);
    }

    removeEventListener(type: string, fn: Function, options?: boolean | EventListenerOptions) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const map = capture ? this.captureListeners : this.bubbleListeners;
      map.get(type)?.delete(fn);
    }

    dispatchEvent(rawEvt: any): boolean {
      const evt = rawEvt || {};
      evt.target = this;
      evt.defaultPrevented = Boolean(evt.defaultPrevented);
      evt.cancelBubble = false;
      evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
      evt.stopPropagation = evt.stopPropagation || (() => { evt.cancelBubble = true; });
      if (evt.bubbles === undefined) evt.bubbles = true;

      const chain: MockElement[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) chain.push(cur);
        cur = cur.parentNode;
      }

      // Capture phase: outer -> inner
      for (let i = chain.length - 1; i >= 0; i--) {
        if (evt.cancelBubble) break;
        const node = chain[i];
        evt.currentTarget = node;
        for (const fn of Array.from(node.captureListeners.get(evt.type) || [])) {
          fn.call(node, evt);
        }
      }

      // Bubble phase: target -> outer -> document -> window
      for (let i = 0; i < chain.length; i++) {
        if (evt.cancelBubble) break;
        const node = chain[i];
        evt.currentTarget = node;
        for (const fn of Array.from(node.bubbleListeners.get(evt.type) || [])) {
          fn.call(node, evt);
        }
        if (!evt.bubbles) break;
      }

      if (evt.bubbles && !evt.cancelBubble) {
        evt.currentTarget = this.ownerDocument;
        for (const fn of Array.from(docBubbleListeners.get(evt.type) || [])) {
          fn.call(this.ownerDocument, evt);
        }
      }
      if (evt.bubbles && !evt.cancelBubble) {
        evt.currentTarget = mockWindow;
        for (const fn of Array.from(windowListeners.get(evt.type) || [])) {
          fn.call(mockWindow, evt);
        }
      }

      return !evt.defaultPrevented;
    }

    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 100, right: 200, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) };
    }

    getClientRects() {
      return [this.getBoundingClientRect()];
    }

    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() {
      if (this.ownerDocument) {
        this.ownerDocument.activeElement = this;
      }
    }

    querySelector(selector: string): MockElement | null {
      return this.querySelectorAll(selector)[0] || null;
    }

    querySelectorAll(selector: string): MockElement[] {
      const results: MockElement[] = [];
      const parts = selector.trim().split(/\s+/);
      const matchSingle = (el: MockElement, sel: string): boolean => {
        if (sel.startsWith('#')) return el.id === sel.slice(1);
        const attrMatch = /^\[([a-zA-Z0-9_-]+)="?([^"\]]+)"?\]$/.exec(sel);
        if (attrMatch) return el.getAttribute(attrMatch[1]) === attrMatch[2];
        return el.tagName.toLowerCase() === sel.toLowerCase();
      };
      const targetSel = parts[parts.length - 1];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (ch instanceof MockElement) {
            if (matchSingle(ch, targetSel)) results.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return results;
    }

    getElementsByClassName(className: string): MockElement[] {
      const target = className.trim();
      const out: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (ch instanceof MockElement) {
            if (!target || ch._classes.has(target)) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }

    getElementsByTagName(tagName: string): MockElement[] {
      const target = tagName.toLowerCase();
      const out: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const ch of n.childNodes) {
          if (ch instanceof MockElement) {
            if (target === '*' || ch.tagName.toLowerCase() === target) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }

    getComputedTextLength() {
      return (this.textContent || '').length * 8;
    }

    getBBox() {
      return { x: 0, y: 0, width: 40, height: 16 };
    }
  }

  class MockHTMLIFrameElement extends MockElement {}
  class MockHTMLInputElement extends MockElement {
    checked = false;
    defaultValue = '';
  }
  class MockHTMLSelectElement extends MockElement {
    multiple = false;
    get value(): string {
      const selectedOpt = this.options.find(o => o.selected);
      if (selectedOpt) return selectedOpt.value;
      if (this._value !== '') return this._value;
      return this.options[0]?.value ?? '';
    }
    set value(v: string) {
      const str = String(v ?? '');
      this._value = str;
      for (const opt of this.options) {
        opt._selected = opt.value === str;
      }
    }
    get selectedIndex(): number {
      return this.options.findIndex(o => o.selected);
    }
    set selectedIndex(idx: number) {
      this.options.forEach((o, i) => {
        o._selected = i === idx;
      });
    }
  }
  class MockHTMLTextAreaElement extends MockElement {}
  class MockHTMLButtonElement extends MockElement {}

  const windowListeners = new Map<string, Set<Function>>();
  const listenerStats = {
    added: new Map<string, number>(),
    removed: new Map<string, number>(),
  };

  const docCaptureListeners = new Map<string, Set<Function>>();
  const docBubbleListeners = new Map<string, Set<Function>>();
  const mountedRoots: MockElement[] = [];

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null as any,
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
    getElementById(id: string): MockElement | null {
      const searchRoot = (rootNode: MockNode): MockElement | null => {
        if (rootNode instanceof MockElement && rootNode.id === id) return rootNode;
        for (const ch of rootNode.childNodes) {
          const found = searchRoot(ch);
          if (found) return found;
        }
        return null;
      };
      for (const r of [doc.body, ...mountedRoots]) {
        if (!r) continue;
        const found = searchRoot(r);
        if (found) return found;
      }
      return null;
    },
    querySelector(sel: string) {
      return doc.body.querySelector(sel);
    },
    querySelectorAll(sel: string) {
      return doc.body.querySelectorAll(sel);
    },
    getElementsByClassName(cls: string) {
      return doc.body.getElementsByClassName(cls);
    },
    getElementsByTagName(tag: string) {
      return doc.body.getElementsByTagName(tag);
    },
    createRange() {
      return {
        setStart() {},
        setEnd() {},
        getClientRects() {
          return [{ top: 0, left: 0, bottom: 20, right: 100, width: 100, height: 20, x: 0, y: 0, toJSON: () => ({}) }];
        },
        getBoundingClientRect() {
          return { top: 0, left: 0, bottom: 20, right: 100, width: 100, height: 20, x: 0, y: 0, toJSON: () => ({}) };
        },
      };
    },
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
    },
    addEventListener(type: string, fn: Function, options?: boolean | AddEventListenerOptions) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const map = capture ? docCaptureListeners : docBubbleListeners;
      if (!map.has(type)) map.set(type, new Set());
      map.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function, options?: boolean | EventListenerOptions) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const map = capture ? docCaptureListeners : docBubbleListeners;
      map.get(type)?.delete(fn);
    },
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
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    requestAnimationFrame: fakeRaf,
    cancelAnimationFrame: fakeCancelRaf,
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLButtonElement: MockHTMLButtonElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    matchMedia: (query: string) => ({
      matches: query.includes('1280'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() { return true; },
    }),
    addEventListener(type: string, fn: Function) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
      listenerStats.added.set(type, (listenerStats.added.get(type) || 0) + 1);
    },
    removeEventListener(type: string, fn: Function) {
      const set = windowListeners.get(type);
      if (set && set.has(fn)) {
        set.delete(fn);
        listenerStats.removed.set(type, (listenerStats.removed.get(type) || 0) + 1);
      }
    },
    dispatchWindowEvent(type: string, extra: Record<string, any> = {}) {
      const set = windowListeners.get(type);
      if (!set) return;
      const evt = { type, target: mockWindow, currentTarget: mockWindow, ...extra };
      for (const fn of Array.from(set)) {
        fn.call(mockWindow, evt);
      }
    },
    getComputedStyle: (el?: any) => ({
      direction: 'rtl',
      display: el?.style?.display || '',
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
      getPropertyValue: (prop: string) => (prop === 'display' ? el?.style?.display || '' : ''),
    }),
  };
  doc.defaultView = mockWindow;

  const copiedTexts: string[] = [];
  let pendingClipboardResolve: (() => void) | null = null;
  const mockClipboard = {
    writeText: (text: string) => {
      copiedTexts.push(text);
      return new Promise<void>((resolve) => {
        pendingClipboardResolve = resolve;
      });
    },
  };

  const prevNav = (globalThis as any).navigator;
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent: 'Mozilla/5.0 Chrome/120.0.0.0',
        clipboard: mockClipboard,
      },
    });
  } catch {
    // ignore if non-configurable
  }

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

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
  (globalThis as any).requestAnimationFrame = fakeRaf;
  (globalThis as any).cancelAnimationFrame = fakeCancelRaf;
  globalThis.setTimeout = fakeSetTimeout;
  globalThis.clearTimeout = fakeClearTimeout;

  const registerContainer = (el: MockElement) => {
    doc.body.appendChild(el);
    if (!mountedRoots.includes(el)) mountedRoots.push(el);
  };

  const advanceTime = async (ms: number) => {
    const targetTime = nowMs + ms;
    while (true) {
      let earliest: ScheduledTimer | null = null;
      for (const t of timers.values()) {
        if (!t.cleared && t.fireAt <= targetTime) {
          if (!earliest || t.fireAt < earliest.fireAt || (t.fireAt === earliest.fireAt && t.id < earliest.id)) {
            earliest = t;
          }
        }
      }
      if (!earliest) break;
      nowMs = earliest.fireAt;
      timers.delete(earliest.id);
      await act(async () => {
        earliest!.fn(...earliest!.args);
      });
    }
    nowMs = targetTime;
  };

  const flushRaf = async () => {
    const entries = Array.from(rafQueue.entries());
    rafQueue.clear();
    await act(async () => {
      for (const [, cb] of entries) cb(nowMs);
    });
  };

  const getWindowListenerCount = (type: string) => windowListeners.get(type)?.size || 0;

  return {
    document: doc,
    window: mockWindow,
    localStorage: mockLocalStorage,
    timers,
    getTotalTimersCleared: () => totalTimersCleared,
    getNow: () => nowMs,
    advanceTime,
    flushRaf,
    getWindowListenerCount,
    listenerStats,
    copiedTexts,
    resolveClipboard: async () => {
      if (pendingClipboardResolve) {
        const res = pendingClipboardResolve;
        pendingClipboardResolve = null;
        await act(async () => {
          res();
          await Promise.resolve();
        });
      }
    },
    registerContainer,
    MockElement,
    restore() {
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
      for (const [k, v] of Object.entries(saved)) {
        if (k === 'setTimeout' || k === 'clearTimeout') continue;
        if (k === 'navigator') {
          try {
            Object.defineProperty(globalThis, 'navigator', {
              configurable: true,
              value: prevNav,
            });
          } catch {
            // ignore
          }
          continue;
        }
        if (v === undefined) {
          delete (globalThis as any)[k];
        } else {
          (globalThis as any)[k] = v;
        }
      }
    },
    origSetTimeout,
  };
}

function walkElements(root: any, predicate: (el: any) => boolean): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    if (n && n.nodeType === 1 && predicate(n)) out.push(n);
    for (const ch of n?.childNodes || []) walk(ch);
  };
  walk(root);
  return out;
}

function getReactProps(el: any): Record<string, any> | null {
  if (!el) return null;
  const key = Object.keys(el).find(k => k.startsWith('__reactProps$'));
  return key ? el[key] : null;
}

async function clickElement(el: any) {
  await act(async () => {
    el.dispatchEvent({ type: 'click', bubbles: true });
  });
}

async function setInputValueAndEnter(inputEl: any, newValue: string) {
  await act(async () => {
    inputEl.value = newValue;
    const props = getReactProps(inputEl);
    props?.onChange?.({ target: inputEl, currentTarget: inputEl });
  });
  await act(async () => {
    const props = getReactProps(inputEl);
    props?.onKeyDown?.({ key: 'Enter', preventDefault() {}, target: inputEl, currentTarget: inputEl });
  });
}

async function changeSelectValue(selectEl: any, newValue: string | number) {
  await act(async () => {
    selectEl.value = String(newValue);
    const props = getReactProps(selectEl);
    props?.onChange?.({ target: selectEl, currentTarget: selectEl });
  });
}

describe('Phase 2C Wave 1 Batch 3 — Component Lifecycle, Listeners, Timers & Stale Closures', () => {
  test('1. MushafComparisonLab: hiding (display:none / isActive=false) stops shared selectedReaderSurah overwrite and cancels scroll timers, resuming cleanly on reopen', async () => {
    const env = installBehavioralTestEnv();
    const container = env.document.createElement('div');
    env.registerContainer(container);
    const root = createRoot(container);

    let corpusCtx: ReturnType<typeof useQuranCorpus> | null = null;
    const ContextSpy: React.FC = () => {
      corpusCtx = useQuranCorpus();
      return null;
    };

    const Harness: React.FC<{ isActive: boolean; forceDisplayNone?: boolean }> = ({
      isActive,
      forceDisplayNone = false,
    }) => (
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
              OverlayProvider,
              null,
              React.createElement(ContextSpy),
              React.createElement(
                'div',
                { style: { display: forceDisplayNone || !isActive ? 'none' : 'block' } },
                React.createElement(MushafComparisonLab, { isActive })
              )
            )
          )
        )
      )
    );

    try {
      await act(async () => {
        root.render(React.createElement(Harness, { isActive: true }));
      });
      await env.advanceTime(350);

      assert.equal(corpusCtx!.selectedReaderSurah, 1);

      // Click "المختلفة" filter button while lab is active/visible -> Surah 1 has no ayah diff, so it switches to Surah 2
      const diffFilterBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('المختلفة')
      )[0];
      assert.ok(diffFilterBtn, 'Expected المختلفة filter button in MushafComparisonLab');
      await clickElement(diffFilterBtn);

      assert.equal(
        corpusCtx!.selectedReaderSurah,
        2,
        'Visible lab auto-selects first matching surah (2) when Surah 1 is excluded by diff filter'
      );

      // Now hide MushafComparisonLab (simulating App tab switch while keeping it mounted)
      await act(async () => {
        root.render(React.createElement(Harness, { isActive: false }));
      });

      // Another component (e.g. QuranReader) updates shared selectedReaderSurah back to 1
      await act(async () => {
        corpusCtx!.setSelectedReaderSurah(1);
      });
      await env.advanceTime(50);

      assert.equal(
        corpusCtx!.selectedReaderSurah,
        1,
        'Hidden MushafComparisonLab must NOT overwrite selectedReaderSurah back to 2'
      );

      // Also verify DOM-only display:none (even if isActive prop stays true) stops unintended sync
      await act(async () => {
        root.render(React.createElement(Harness, { isActive: true, forceDisplayNone: true }));
      });
      await act(async () => {
        corpusCtx!.setSelectedReaderSurah(3);
      });
      await env.advanceTime(50);
      assert.equal(
        corpusCtx!.selectedReaderSurah,
        3,
        'MushafComparisonLab hidden only via ancestor display:none must not overwrite selectedReaderSurah'
      );

      // Re-open the lab via tab activation (isActive: false -> true, forceDisplayNone: false)
      // while shared selectedReaderSurah is 1 (excluded by diff filter) -> normal sync resumes and selects Surah 2
      await act(async () => {
        root.render(React.createElement(Harness, { isActive: false, forceDisplayNone: true }));
      });
      await act(async () => {
        corpusCtx!.setSelectedReaderSurah(1);
      });
      await act(async () => {
        root.render(React.createElement(Harness, { isActive: true, forceDisplayNone: false }));
      });
      await env.advanceTime(50);

      assert.equal(
        corpusCtx!.selectedReaderSurah,
        2,
        'Re-opening MushafComparisonLab resumes normal filter synchronization'
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
      await new Promise(resolve => env.origSetTimeout(resolve, 10));
      env.restore();
    }
  });

  test('2. WordComparatorLab: window click listener scopes strictly to token popover lifecycle without duplicates and cleans all timers on repeat/unmount', async () => {
    const env = installBehavioralTestEnv();
    const container = env.document.createElement('div');
    env.registerContainer(container);
    const root = createRoot(container);

    const consoleErrors: string[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(a => String(a)).join(' '));
    };

    try {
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
                    OverlayProvider,
                    null,
                    React.createElement(WordComparatorLab, {})
                  )
                )
              )
            )
          );
        });
      } catch (err: any) {
        if (err?.errors && Array.isArray(err.errors)) {
          throw new Error(
            'WordComparatorLab render AggregateError: ' +
              err.errors.map((e: any) => e?.stack || String(e)).join('\n---\n')
          );
        }
        throw err;
      }

      // Initially no token popover is open -> 0 window click listeners
      assert.equal(
        env.getWindowListenerCount('click'),
        0,
        'WordComparatorLab must not keep a global window click listener registered while popover is closed'
      );

      // Navigate to "جدول السور والشواهد" tab to access matched ayah tokens & copy buttons
      const versesTabBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('جدول السور والشواهد')
      )[0];
      assert.ok(versesTabBtn, 'Expected جدول السور والشواهد nav button');
      await clickElement(versesTabBtn);

      // Click on a highlighted token host (HighlightedQuranText uses Range.getClientRects() hit-testing on a single unbroken TextNode)
      const tokenSpans = walkElements(
        container,
        el => el.tagName === 'SPAN' && el.getAttribute('data-testid') === 'exact-search-highlight' && typeof getReactProps(el)?.onClick === 'function'
      );
      assert.ok(tokenSpans.length > 0, 'Expected at least one interactive matched token host');
      await act(async () => {
        tokenSpans[0].dispatchEvent({ type: 'click', bubbles: true, clientX: 10, clientY: 10 });
      });

      assert.equal(
        env.getWindowListenerCount('click'),
        1,
        'Opening token popover must register exactly one window click listener'
      );

      // Trigger another state update while popover is already open (e.g. clicking another token directly) -> still at most 1 click listener!
      if (tokenSpans.length > 1) {
        await act(async () => {
          tokenSpans[1].dispatchEvent({ type: 'click', bubbles: true, clientX: 10, clientY: 10 });
        });
        assert.equal(
          env.getWindowListenerCount('click'),
          1,
          'Switching token popover must never accumulate duplicate window click listeners'
        );
      }

      // Triggering an outside window click closes popover and removes the click listener
      await act(async () => {
        env.window.dispatchWindowEvent('click');
      });
      assert.equal(
        env.getWindowListenerCount('click'),
        0,
        'Outside click closes popover and removes the window click listener'
      );

      // Test rapid consecutive handleImmediateApply calls -> cancels previous 15ms timer
      const applyBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('تحديث الفحص')
      )[0];
      assert.ok(applyBtn, 'Expected تحديث الفحص button');
      const clearedBeforeApply = env.getTotalTimersCleared();
      await clickElement(applyBtn);
      await clickElement(applyBtn);
      assert.ok(
        env.getTotalTimersCleared() > clearedBeforeApply,
        'Consecutive handleImmediateApply calls must clear previous apply timer'
      );
      await env.advanceTime(30);

      // Test handleCopyAyah consecutive clicks + unmount during active timer & popover
      const copyBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('title') === 'نسخ الشاهد القرآني مع التوثيق'
      )[0];
      assert.ok(copyBtn, 'Expected copy ayah citation button');

      await clickElement(copyBtn);
      await env.resolveClipboard();
      const clearsBeforeSecondCopy = env.getTotalTimersCleared();
      await clickElement(copyBtn);
      await env.resolveClipboard();
      assert.ok(
        env.getTotalTimersCleared() > clearsBeforeSecondCopy,
        'Consecutive ayah copies must clear prior 2000ms reset timer'
      );

      // Re-open token popover and start an immediate apply timer, then unmount immediately
      const tokenForUnmount = walkElements(
        container,
        el => el.tagName === 'SPAN' && el.getAttribute('data-testid') === 'exact-search-highlight' && typeof getReactProps(el)?.onClick === 'function'
      )[0];
      assert.ok(tokenForUnmount, 'Expected matched token host before unmount');
      await act(async () => {
        tokenForUnmount.dispatchEvent({ type: 'click', bubbles: true, clientX: 10, clientY: 10 });
      });
      assert.equal(env.getWindowListenerCount('click'), 1);
      await clickElement(applyBtn);

      const clearsBeforeUnmount = env.getTotalTimersCleared();
      await act(async () => {
        root.unmount();
      });

      assert.equal(
        env.getWindowListenerCount('click'),
        0,
        'Unmounting WordComparatorLab must remove active window click listener'
      );
      assert.ok(
        env.getTotalTimersCleared() > clearsBeforeUnmount,
        'Unmounting WordComparatorLab must clear pending copy/apply timers'
      );

      // Advancing clock past all timer delays after unmount must produce zero React state update errors
      await env.advanceTime(3000);
      assert.deepEqual(consoleErrors, [], `Unexpected console errors after unmount: ${consoleErrors.join('\n')}`);
    } catch (err: any) {
      if (err?.errors && Array.isArray(err.errors)) {
        throw new Error(
          'Test 2 AggregateError: ' + err.errors.map((e: any) => e?.stack || String(e)).join('\n---\n')
        );
      }
      throw err;
    } finally {
      console.error = origError;
      await new Promise(resolve => env.origSetTimeout(resolve, 10));
      env.restore();
    }
  });

  test('3 & 4. QuranReader: overlapping highlight timers do not clobber newer ayah highlight, and unmount during active timer/resize listener cleans everything up', async () => {
    const env = installBehavioralTestEnv();
    const container = env.document.createElement('div');
    env.registerContainer(container);
    const root = createRoot(container);

    const consoleErrors: string[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(a => String(a)).join(' '));
    };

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
                  OverlayProvider,
                  null,
                  React.createElement(QuranReader, {})
                )
              )
            )
          )
        );
      });

      const getDesktopJumpForm = () => {
        const forms = walkElements(container, el => el.tagName === 'FORM');
        return forms.find(f =>
          walkElements(f, c => c.tagName === 'BUTTON' && c.textContent.trim() === 'انتقال').length > 0
        );
      };

      const jumpToAyah = async (ayahNum: number) => {
        const form = getDesktopJumpForm();
        assert.ok(form, 'Expected jump-to-ayah form in QuranReader');
        const inputEl = walkElements(form, el => el.tagName === 'INPUT')[0];
        assert.ok(inputEl, 'Expected ayah number input');
        await act(async () => {
          inputEl.value = String(ayahNum);
          getReactProps(inputEl)?.onChange?.({ target: inputEl, currentTarget: inputEl });
        });
        await act(async () => {
          getReactProps(form)?.onSubmit?.({ preventDefault() {}, target: form, currentTarget: form });
        });
      };

      const isAyahHighlighted = (ayahNum: number) => {
        const ayahEl = env.document.getElementById(`ayah-${ayahNum}`);
        return Boolean(ayahEl && ayahEl.className.includes('ring-2'));
      };

      // T = 0ms: highlight Ayah 1 (3500ms timer #1 starts)
      await jumpToAyah(1);
      assert.equal(isAyahHighlighted(1), true, 'Ayah 1 should be highlighted immediately after jump');

      // T = 2000ms: before timer #1 expires, jump to Ayah 2 (cancels timer #1, starts timer #2 for 3500ms -> T=5500ms)
      await env.advanceTime(2000);
      await jumpToAyah(2);
      assert.equal(isAyahHighlighted(1), false);
      assert.equal(isAyahHighlighted(2), true, 'Ayah 2 should become highlighted at t=2000ms');

      // T = 3600ms (past timer #1's original 3500ms expiry!): Ayah 2 MUST STILL be highlighted
      await env.advanceTime(1600);
      assert.equal(
        isAyahHighlighted(2),
        true,
        'Old highlight timer #1 must NOT clear newer Ayah 2 highlight before timer #2 completes 3500ms'
      );

      // T = 5600ms (past timer #2's 3500ms window): highlight should now clear naturally
      await env.advanceTime(2000);
      assert.equal(
        isAyahHighlighted(2),
        false,
        'Ayah 2 highlight clears once timer #2 completes its full 3500ms'
      );

      // Scenario 4: Start a new highlight timer AND start sidebar drag resize, then unmount mid-flight
      await jumpToAyah(3);
      assert.equal(isAyahHighlighted(3), true);

      const resizeHandle = walkElements(
        container,
        el => el.getAttribute('aria-label') === 'تغيير عرض اللوحة الجانبية'
      )[0];
      assert.ok(resizeHandle, 'Expected sidebar resize handle');
      await act(async () => {
        getReactProps(resizeHandle)?.onPointerDown?.({
          preventDefault() {},
          clientX: 400,
          currentTarget: resizeHandle,
        });
      });

      assert.equal(env.getWindowListenerCount('pointermove'), 1, 'Drag start attaches window pointermove');
      assert.equal(env.getWindowListenerCount('pointerup'), 1, 'Drag start attaches window pointerup');
      assert.equal(env.getWindowListenerCount('pointercancel'), 1, 'Drag start attaches window pointercancel');

      const clearsBeforeUnmount = env.getTotalTimersCleared();
      await act(async () => {
        root.unmount();
      });

      assert.equal(env.getWindowListenerCount('pointermove'), 0, 'Unmount must remove window pointermove');
      assert.equal(env.getWindowListenerCount('pointerup'), 0, 'Unmount must remove window pointerup');
      assert.equal(env.getWindowListenerCount('pointercancel'), 0, 'Unmount must remove window pointercancel');
      assert.equal(env.getWindowListenerCount('scroll'), 0, 'Unmount must remove window scroll listener');
      assert.ok(
        env.getTotalTimersCleared() > clearsBeforeUnmount,
        'Unmount must clear active highlight timer'
      );

      // Dispatching late pointermove + advancing past timer expiry after unmount must not throw or warn
      await act(async () => {
        env.window.dispatchWindowEvent('pointermove', { clientX: 520 });
      });
      await env.advanceTime(4000);
      assert.deepEqual(consoleErrors, [], `Unexpected console errors after unmount: ${consoleErrors.join('\n')}`);
    } finally {
      console.error = origError;
      await new Promise(resolve => env.origSetTimeout(resolve, 10));
      env.restore();
    }
  });

  test('5. SurahComparator: callbacks & barPairIndices handlers read live state instead of stale closures across batched mutations and views', async () => {
    const env = installBehavioralTestEnv();
    const container = env.document.createElement('div');
    env.registerContainer(container);
    const root = createRoot(container);

    const allSurahs = surahsFatihahRaw as unknown as SurahData[];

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
                  OverlayProvider,
                  null,
                  React.createElement(SurahComparator, {
                    surahs: allSurahs,
                    initialSurahIds: [1, 2, 3, 4],
                    onSelectSurah: () => {},
                  })
                )
              )
            )
          )
        );
      });

      // Helper to read currently displayed surah IDs from the picker hidden selects (#select-comparator-surah-N)
      const getSelectedSurahIds = () => {
        const selects = walkElements(
          container,
          el => el.tagName === 'SELECT' && typeof el.id === 'string' && el.id.startsWith('select-comparator-surah-')
        ).sort((a, b) => a.id.localeCompare(b.id));
        return selects.map(sel => Number(sel.value));
      };

      assert.deepEqual(getSelectedSurahIds(), [1, 2, 3, 4]);

      // 5a. Batch two consecutive removals reading an already-captured callback reference from render #1
      // With stale closures (`selectedIds` captured from render #1), calling remove(0) twice in one batch
      // reads [1,2,3,4] both times and leaves 3 surahs instead of 2! With selectedIdsRef, it yields [3, 4].
      const firstCardRemoveBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('title') === 'إزالة هذه السورة من المقارنة'
      )[0];
      assert.ok(firstCardRemoveBtn, 'Expected remove surah button');
      const capturedStaleRemoveHandler = getReactProps(firstCardRemoveBtn)?.onClick;
      assert.equal(typeof capturedStaleRemoveHandler, 'function');

      await act(async () => {
        capturedStaleRemoveHandler();
        capturedStaleRemoveHandler();
      });

      assert.deepEqual(
        getSelectedSurahIds(),
        [3, 4],
        'Invoking stale remove callback twice in the same batch must read latest selectedIdsRef and remove indices consecutively'
      );

      // Reset via Reset button, verify initialSurahIds restored cleanly
      const resetBtn = walkElements(container, el => el.id === 'comparator-reset-button')[0];
      assert.ok(resetBtn);
      await clickElement(resetBtn);
      assert.deepEqual(getSelectedSurahIds(), [1, 2, 3, 4]);

      // 5b. Switch to "تباين وتكرار الحروف" -> "مخطط الأعمدة المقارن" and test barPairIndices + stale barPair callbacks
      const lettersNavBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('تباين وتكرار الحروف')
      )[0];
      assert.ok(lettersNavBtn);
      await clickElement(lettersNavBtn);

      const barChartBtn = walkElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('مخطط الأعمدة المقارن')
      )[0];
      assert.ok(barChartBtn);
      await clickElement(barChartBtn);

      const barSelectA = walkElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'السورة الأولى في مخطط الأعمدة'
      )[0];
      const barSelectB = walkElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'السورة الثانية في مخطط الأعمدة'
      )[0];
      assert.ok(barSelectA && barSelectB, 'Expected dual bar-chart slot selectors');

      // Rapidly change BOTH barSelectA and barSelectB in one batch (simulating stale props closure between events):
      // slot A -> index 2 (Surah 3), slot B -> index 3 (Surah 4)
      await act(async () => {
        getReactProps(barSelectA)?.onChange?.({ target: { value: '2' } });
        getReactProps(barSelectB)?.onChange?.({ target: { value: '3' } });
      });

      assert.equal(barSelectA.value, '2', 'barSelectA must reflect latest index 2');
      assert.equal(barSelectB.value, '3', 'barSelectB must reflect latest index 3 without reverting barSelectA back to 0');
      assert.ok(
        container.textContent.includes(`(أ) ${formatSurahName(allSurahs[2].name)} (#3)`) &&
          container.textContent.includes(`(ب) ${formatSurahName(allSurahs[3].name)} (#4)`),
        'Bar chart must display Surah 3 and Surah 4 matching barPairIndices [2, 3]'
      );

      // Capture the rendered swap button / preset callback on bar chart AFTER changing barPairIndices to [2, 3],
      // change barPairIndices again to [1, 3], then fire the captured bar chart swap button -> must swap slots [1, 3] (Surah 2 <-> Surah 4)!
      const swapBtnInChart = walkElements(
        container,
        el => el.tagName === 'BUTTON' && (el.getAttribute('title') || '').includes('تبديل')
      )[0];
      assert.ok(swapBtnInChart, 'Expected swap button inside LetterComparisonBarChart');

      // Change barSelectA to index 1 (Surah 2), keeping an old reference vs current
      const staleBarSelectAHandler = getReactProps(barSelectA)?.onChange;
      await act(async () => {
        staleBarSelectAHandler({ target: { value: '1' } });
      });
      assert.equal(barSelectA.value, '1');
      assert.equal(barSelectB.value, '3');

      await clickElement(swapBtnInChart);
      // Indices [1, 3] held Surahs [2, 4]; swapping swaps their slots in selectedIds -> [1, 4, 3, 2]
      assert.deepEqual(
        getSelectedSurahIds(),
        [1, 4, 3, 2],
        'Bar chart swap must read latest barPairIndicesRef [1, 3] and swap Surah 2 and Surah 4'
      );
    } catch (err: any) {
      if (err?.errors && Array.isArray(err.errors)) {
        throw new Error(
          'Test 5 AggregateError: ' + err.errors.map((e: any) => e?.stack || String(e)).join('\n---\n')
        );
      }
      throw err;
    } finally {
      await act(async () => {
        root.unmount();
      });
      await new Promise(resolve => env.origSetTimeout(resolve, 10));
      env.restore();
    }
  });
});
