/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Regression & Verification Suite for Statistical Standards Lab Polish:
 * 1. Default hide-tashkeel for Dotless standard + manual override + per-standard isolation + math invariance
 * 2. Complete Quranic diacritic removal across Hafs & Warsh corpora & 114 Surah names (including U+06E1)
 * 3. Unified display transformation helper (single source of truth in dotlessDisplay.ts)
 * 4. Arabic font tokens (--font-sans, --font-heading, --font-quran) & zoom-safe layout classes
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';
import { GlobalStandardsSwitcher } from '../src/components/GlobalStandardsSwitcher';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
} from '../src/utils/statisticalStandardsEngine';
import {
  formatLabQuranDisplayText,
  getDefaultHideTashkeelForStandard,
  isRemovableTashkeelChar,
} from '../src/utils/dotlessDisplay';
import { formatSurahName } from '../src/utils/arabic';

const FORBIDDEN_RESIDUAL_DIACRITIC_REGEX =
  /[\u064B-\u0653\u0656-\u065F\u06D6-\u06DC\u06DE-\u06E3\u06E9-\u06ED]/;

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
      return this.childNodes.map((c) => c.textContent).join('');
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

    addEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type)!.push({ fn, capture });
    }

    removeEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const arr = this.listeners.get(type);
      if (!arr) return;
      this.listeners.set(
        type,
        arr.filter((item) => !(item.fn === fn && item.capture === capture))
      );
    }

    dispatchEvent(ev: any) {
      ev.target = this;
      const path: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        path.push(cur);
        cur = cur.parentNode;
      }
      if (this.ownerDocument) path.push(this.ownerDocument);

      for (let i = path.length - 1; i >= 0; i--) {
        if (ev._stopped) break;
        const node = path[i];
        ev.currentTarget = node;
        for (const l of [...(node.listeners.get(ev.type) || [])].filter((x) => x.capture)) {
          l.fn.call(node, ev);
          if (ev._immediateStopped) break;
        }
      }

      if (ev.bubbles) {
        for (let i = 0; i < path.length; i++) {
          if (ev._stopped) break;
          const node = path[i];
          ev.currentTarget = node;
          for (const l of [...(node.listeners.get(ev.type) || [])].filter((x) => !x.capture)) {
            l.fn.call(node, ev);
            if (ev._immediateStopped) break;
          }
        }
      }
      return !ev.defaultPrevented;
    }
  }

  class MockStyle {
    private props = new Map<string, string>();
    overflow = '';
    zoom = '';
    setProperty(name: string, val: string) {
      this.props.set(name, String(val));
    }
    getPropertyValue(name: string) {
      return this.props.get(name) ?? '';
    }
    removeProperty(name: string) {
      this.props.delete(name);
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style = new MockStyle();
    _classes = new Set<string>();
    _value = '';
    _defaultValue = '';
    _checked = false;
    _selected = false;
    disabled = false;
    type = '';

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }

    get defaultValue() {
      return this._defaultValue;
    }
    set defaultValue(v: string) {
      this._defaultValue = String(v ?? '');
      if (this.tagName === 'TEXTAREA' && !this._value) {
        this._value = this._defaultValue;
      }
    }

    get selected() {
      return this._selected;
    }
    set selected(v: boolean) {
      const next = Boolean(v);
      this._selected = next;
      if (next && this.tagName === 'OPTION') {
        let cur = this.parentNode;
        while (cur && (!(cur instanceof MockElement) || cur.tagName !== 'SELECT')) {
          cur = cur.parentNode;
        }
        if (cur instanceof MockElement && cur.tagName === 'SELECT') {
          for (const opt of cur.options) {
            if (opt !== this) opt._selected = false;
          }
          cur._value = this._value;
        }
      }
    }

    get value() {
      if (this.tagName === 'SELECT') {
        const selectedOpt = this.options.find((o) => o._selected);
        if (selectedOpt) return selectedOpt.value;
      }
      return this._value;
    }
    set value(v: string) {
      this._value = String(v ?? '');
      if (this.tagName === 'SELECT') {
        for (const opt of this.options) {
          opt._selected = opt.value === this._value;
        }
      }
    }
    get checked() {
      return this._checked;
    }
    set checked(v: boolean) {
      this._checked = Boolean(v);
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
          names.forEach((n) => self._classes.add(n));
        },
        remove(...names: string[]) {
          names.forEach((n) => self._classes.delete(n));
        },
        contains(n: string) {
          return self._classes.has(n);
        },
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
      if (name === 'type') this.type = String(value);
    }
    getAttribute(name: string) {
      if (name === 'class') return this.className || null;
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'class') this.className = '';
    }
    hasAttribute(name: string) {
      return this.attributes.has(name);
    }
    focus() {}
    blur() {}
    scrollIntoView() {}
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 };
    }
    contains(other: MockNode | null) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    matchesSelector(selector: string): boolean {
      const parts = selector
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return parts.some((part) => {
        if (part.startsWith('.')) return this._classes.has(part.slice(1));
        if (part.startsWith('#')) return this.getAttribute('id') === part.slice(1);
        const attrMatch = part.match(/^([a-z0-9*_-]+)?\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/i);
        if (attrMatch) {
          const tag = attrMatch[1];
          const attr = attrMatch[2];
          const val = attrMatch[3];
          if (tag && tag !== '*' && this.tagName !== tag.toUpperCase()) return false;
          const actual = this.getAttribute(attr);
          return val === undefined ? actual !== null : actual === val;
        }
        const baseTag = part.split(':')[0].trim().toUpperCase();
        return Boolean(baseTag) && this.tagName === baseTag;
      });
    }
    querySelectorAll(selector: string): MockElement[] {
      const out: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c instanceof MockElement) {
            if (c.matchesSelector(selector)) out.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector: string): MockElement | null {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  class MockEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented = false;
    _stopped = false;
    _immediateStopped = false;
    target: any = null;
    currentTarget: any = null;

    constructor(type: string, init: { bubbles?: boolean; cancelable?: boolean } = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this._stopped = true;
    }
    stopImmediatePropagation() {
      this._stopped = true;
      this._immediateStopped = true;
    }
  }

  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  class MockHTMLInputElement extends MockElement {}
  class MockHTMLSelectElement extends MockElement {}
  class MockHTMLTextAreaElement extends MockElement {}
  class MockHTMLIFrameElement extends MockElement {}

  const docListeners = new Map<string, Array<{ fn: Function; capture: boolean }>>();
  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    listeners: docListeners,
    documentElement: null as any,
    body: null as any,
    head: null as any,
    activeElement: null as any,
    createElement(tag: string) {
      const upper = tag.toUpperCase();
      if (upper === 'INPUT') return new MockHTMLInputElement(tag, doc);
      if (upper === 'SELECT') return new MockHTMLSelectElement(tag, doc);
      if (upper === 'TEXTAREA') return new MockHTMLTextAreaElement(tag, doc);
      if (upper === 'IFRAME') return new MockHTMLIFrameElement(tag, doc);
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
    getElementById(id: string) {
      return doc.documentElement.querySelector(`[id="${id}"]`);
    },
    querySelector(selector: string) {
      return doc.documentElement.querySelector(selector);
    },
    querySelectorAll(selector: string) {
      return doc.documentElement.querySelectorAll(selector);
    },
    addEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type)!.push({ fn, capture });
    },
    removeEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const arr = docListeners.get(type);
      if (!arr) return;
      docListeners.set(
        type,
        arr.filter((item) => !(item.fn === fn && item.capture === capture))
      );
    },
  };
  doc.documentElement = new MockElement('html', doc);
  doc.body = new MockElement('body', doc);
  doc.head = new MockElement('head', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const pendingTimers = new Set<any>();

  const win: any = {
    document: doc,
    localStorage: mockLocalStorage,
    navigator: { clipboard: { writeText: async () => {} } },
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    Event: MockEvent,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ overflow: 'visible', zoom: '1' }),
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        cb(0);
      }, 0);
      pendingTimers.add(id);
      return id;
    },
    cancelAnimationFrame: (id: any) => {
      pendingTimers.delete(id);
      clearTimeout(id);
    },
  };
  doc.defaultView = win;

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockHTMLInputElement;
  (globalThis as any).HTMLSelectElement = MockHTMLSelectElement;
  (globalThis as any).HTMLTextAreaElement = MockHTMLTextAreaElement;
  (globalThis as any).HTMLIFrameElement = MockHTMLIFrameElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).Event = MockEvent;
  (globalThis as any).getComputedStyle = win.getComputedStyle;
  (globalThis as any).requestAnimationFrame = win.requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = win.cancelAnimationFrame;
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  function findElements(root: MockNode, pred: (el: MockElement) => boolean): MockElement[] {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  }

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    });
  }

  async function triggerReactChange(el: MockElement, nextValue: string) {
    await act(async () => {
      const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
      const props = key ? (el as any)[key] : {};
      el.value = String(nextValue);
      if (typeof props.onChange === 'function') {
        props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
      }
    });
  }

  return {
    document: doc,
    findElements,
    clickElement,
    triggerReactChange,
    restore() {
      for (const id of pendingTimers) clearTimeout(id);
      pendingTimers.clear();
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
    },
  };
}

function mountLabTree() {
  return React.createElement(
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
          React.createElement(
            'div',
            null,
            React.createElement(GlobalStandardsSwitcher, { labelMode: 'full' }),
            React.createElement(StatisticalStandardsLab)
          )
        )
      )
    )
  );
}

describe('Statistical Standards Lab Polish: Hide Tashkeel, Fonts, Zoom & Corpus Diacritic Stripping', () => {
  test('1. Unified display helper removes 100% of tashkeel & U+06E1 across all 114 Surahs & Ayahs in Hafs & Warsh while keeping structural Rasm', () => {
    assert.equal(getDefaultHideTashkeelForStandard(BASELINE_STANDARD_PROFILE), false);
    assert.equal(getDefaultHideTashkeelForStandard(DOTLESS_CATEGORIES_PROFILE), true);
    assert.equal(isRemovableTashkeelChar('\u06E1'), true, 'U+06E1 (Quranic sukun رأس الخاء) must be treated as removable tashkeel');

    const corpusPaths = [
      'src/data/quranCorpus.json',
      'src/data/madani/quranCorpus_madani.json',
    ];

    for (const relPath of corpusPaths) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const surahs = Array.isArray(raw) ? raw : raw.surahs;
      assert.equal(surahs.length, 114, `${relPath} must have 114 surahs`);

      for (const s of surahs) {
        const displayName = formatLabQuranDisplayText(formatSurahName(s.name), true);
        assert.equal(
          FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(displayName),
          false,
          `Surah ${s.number} name "${displayName}" in ${relPath} must have zero residual diacritics`
        );

        for (const ayah of s.ayahs) {
          const stripped = formatLabQuranDisplayText(ayah.textUthmani, true);
          assert.equal(
            FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(stripped),
            false,
            `${relPath} Surah ${s.number}:${ayah.numberInSurah} must have zero residual diacritics`
          );
        }
      }
    }

    // Specific verification of structural Rasm preservation + U+06E1 removal
    assert.equal(formatLabQuranDisplayText('آلِ عِمۡرَانَ', true), 'آل عمران');
    assert.equal(formatLabQuranDisplayText('سُورَةُ ٱلفَاتِحَةِ', true), 'سورة ٱلفاتحة');
    assert.equal(formatLabQuranDisplayText('لَا إِلَٰهَ إِلَّا ٱللَّهُ', true), 'لا إلٰه إلا ٱلله');
    assert.equal(formatLabQuranDisplayText('سُورَةُ المَائـِدَةِ', true), 'سورة المائـدة');

    // Non-destructiveness: toggling off returns exact raw text untouched
    const sample = 'قُلْ هُوَ ٱللَّهُ أَحَدٌ';
    assert.equal(formatLabQuranDisplayText(sample, false), sample);
  });

  test('2. Selecting Dotless standard auto-enables hide-tashkeel across Lab, Surahs, Modal & Researcher tabs; supports manual toggle, isolated Default state, and exact math invariance', async () => {
    const env = installDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountLabTree());
      });

      const getHideTashkeelSwitch = () =>
        env.findElements(
          container,
          (el) =>
            el.tagName === 'BUTTON' &&
            el.getAttribute('role') === 'switch' &&
            el.getAttribute('aria-label') === 'إخفاء التشكيل في نصوص المختبر'
        )[0];

      const getPreviewBox = () =>
        env.findElements(container, (el) => el.hasAttribute('data-lab-quran-preview'))[0];

      const getPreviewInput = () =>
        env.findElements(
          container,
          (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'نص المعاينة الفورية'
        )[0];

      const getTotalMatch = () => {
        const m = container.textContent.match(/([\d,]+)\s*وحدة في المصحف/);
        assert.ok(m, 'Header must render Quran total units');
        return m[1];
      };

      const radioOptions = env.findElements(container, (el) => el.getAttribute('role') === 'radio');
      assert.equal(radioOptions.length, 2);

      // Baseline Default state: hide-tashkeel OFF, preview shows tashkeel
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'false');
      assert.ok(getPreviewBox().textContent.includes('قُلْ هُوَ'));
      assert.equal(getPreviewInput().value, 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ');

      // Switch to معيار بدون تنقيط -> hide-tashkeel auto-enables
      await env.clickElement(radioOptions[1]);
      assert.equal(radioOptions[1].getAttribute('aria-checked'), 'true');
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'true');

      // Live preview block & Laam-Alif sample button drop diacritics, raw input remains untouched
      assert.equal(getPreviewBox().textContent.trim(), 'قل هو ٱلله أحد ٱلله ٱلصمد');
      assert.equal(FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(getPreviewBox().textContent), false);
      assert.equal(getPreviewInput().value, 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ');
      assert.ok(container.textContent.includes('لا إلٰه إلا ٱلله'));

      // Check statistical counts remain invariant under Dotless when toggling hideTashkeel
      const dotlessTotalHidden = getTotalMatch();
      const previewUnitsDotlessHidden = analyzeTextWithStandard(
        getPreviewInput().value,
        DOTLESS_CATEGORIES_PROFILE
      ).totalUnits;

      // Switch to Surahs (114) and verify Aal-Imran & Fatiha render without tashkeel or U+06E1
      const surahsTabBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('السور (114)')
      )[0];
      await env.clickElement(surahsTabBtn);

      const surah3Btn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('3.') && el.textContent.includes('مدنية')
      )[0];
      assert.ok(surah3Btn);
      assert.equal(surah3Btn.textContent.includes('\u06E1'), false, 'U+06E1 must be stripped from Surah 3 label');
      assert.equal(FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(surah3Btn.textContent), false);
      assert.ok(surah3Btn.textContent.includes('ال عمران'));

      // Open SurahDetailModal for Surah 3 and verify modal heading renders cleanly without tashkeel
      await env.clickElement(surah3Btn);
      const modalHeading = env.findElements(
        env.document.body,
        (el) => el.tagName === 'H3' && el.className.includes('font-heading')
      )[0];
      assert.ok(modalHeading);
      assert.equal(modalHeading.textContent.includes('\u06E1'), false);
      assert.equal(FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(modalHeading.textContent), false);
      assert.ok(modalHeading.textContent.includes('ال عمران'));

      const closeModalBtn = env.findElements(
        env.document.body,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'إغلاق تفاصيل السورة'
      )[0];
      await env.clickElement(closeModalBtn);

      // Manual override on Dotless: toggle switch OFF -> shows diacritics again without altering counts
      await env.clickElement(getHideTashkeelSwitch());
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'false');
      assert.ok(getPreviewBox().textContent.includes('قُلْ هُوَ'));
      assert.ok(container.textContent.includes('لَا إِلَٰهَ إِلَّا ٱللَّهُ'));
      assert.equal(getTotalMatch(), dotlessTotalHidden, 'Toggling hide-tashkeel must never change corpus totals');
      assert.equal(
        analyzeTextWithStandard(getPreviewInput().value, DOTLESS_CATEGORIES_PROFILE).totalUnits,
        previewUnitsDotlessHidden
      );

      // Turn back ON on Dotless and verify ResearcherSettingsView reflects stripped Quranic examples
      await env.clickElement(getHideTashkeelSwitch());
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'true');

      const researcherBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      await env.clickElement(researcherBtn);

      const hamzaTab = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الهمزات والألفات'
      )[0];
      await env.clickElement(hamzaTab);
      const quranSpansInHamza = env.findElements(
        container,
        (el) => el.tagName === 'SPAN' && el.className.includes('font-quran')
      );
      assert.ok(quranSpansInHamza.length > 0);
      for (const sp of quranSpansInHamza) {
        assert.equal(
          FORBIDDEN_RESIDUAL_DIACRITIC_REGEX.test(sp.textContent),
          false,
          `Researcher example "${sp.textContent}" must not retain tashkeel when hidden`
        );
      }

      // Back to Level 1, switch back to المعيار الافتراضي -> Default respects its own isolated state (OFF)
      const backBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('العودة إلى الاستخدام المبسط')
      )[0];
      assert.ok(backBtn);
      await env.clickElement(backBtn);

      const radioAfterReturn = env.findElements(container, (el) => el.getAttribute('role') === 'radio');
      await env.clickElement(radioAfterReturn[0]);
      assert.equal(radioAfterReturn[0].getAttribute('aria-checked'), 'true');
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'false');
      assert.ok(getPreviewBox().textContent.includes('قُلْ هُوَ'));

      // Toggle Default ON, switch to Dotless and turn Dotless OFF, then return to Default -> must still be ON (zero cross-contamination)
      await env.clickElement(getHideTashkeelSwitch());
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'true');
      await env.clickElement(radioAfterReturn[1]);
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'true');
      await env.clickElement(getHideTashkeelSwitch());
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'false');
      await env.clickElement(radioAfterReturn[0]);
      assert.equal(getHideTashkeelSwitch().getAttribute('aria-checked'), 'true');

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise((r) => setTimeout(r, 10));
      env.restore();
    }
  });

  test('3. Restored Arabic font tokens (--font-sans, --font-heading, --font-quran), unified stripping architecture, and zoom-safe contracts', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    assert.match(
      css,
      /@theme\s*\{[\s\S]*--font-sans:\s*'IBM Plex Sans Arabic'/,
      'Tailwind v4 @theme must map --font-sans to IBM Plex Sans Arabic so body.font-sans renders correctly'
    );
    assert.ok(css.includes("--font-heading: 'Amiri'"), 'Heading font token must remain Amiri');
    assert.ok(css.includes("--font-quran-hafs: 'KFGQPC Uthmanic Hafs'"), 'Hafs font token must remain KFGQPC Uthmanic Hafs');

    const labSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StatisticalStandardsLab.tsx'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/standards/SurahDetailModal.tsx'), 'utf8');
    const researcherSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/standards/ResearcherSettingsView.tsx'), 'utf8');
    const tableSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/standards/UnifiedCategoryTable.tsx'), 'utf8');

    // Unified display utility reuse (no duplicated stripping regexes in UI components)
    for (const [name, src] of [
      ['StatisticalStandardsLab.tsx', labSrc],
      ['SurahDetailModal.tsx', modalSrc],
      ['ResearcherSettingsView.tsx', researcherSrc],
    ]) {
      assert.ok(src.includes('formatLabQuranDisplayText'), `${name} must use formatLabQuranDisplayText from dotlessDisplay.ts`);
      assert.equal(/064[bB]|065[0-9a-fA-F]/.test(src), false, `${name} must not duplicate Unicode tashkeel regexes`);
    }

    // Zoom-safe table & font classes
    assert.ok(tableSrc.includes('minmax(0,2.2fr)'), 'UnifiedCategoryTable must use minmax(0,...) so middle column shrinks under CSS zoom');
    assert.ok(labSrc.includes('font-heading'), 'Lab must apply Amiri font-heading to title & surah names');
    assert.ok(labSrc.includes('font-quran'), 'Lab must apply KFGQPC font-quran to Quranic preview & samples');
    assert.ok(modalSrc.includes('grid-cols-1 sm:grid-cols-3'), 'SurahDetailModal summary grid must stack cleanly on narrow viewports');
  });
});
