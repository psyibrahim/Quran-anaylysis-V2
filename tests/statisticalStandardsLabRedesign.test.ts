/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive UI & Behavioral Test Suite for the Minimalist Level 1 Redesign
 * (Two Primary Standards + Unified Assignment/Results Table) and Level 2 Researcher Workspace
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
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
  STORAGE_KEY_STANDARDS,
} from '../src/utils/statisticalStandardsEngine';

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
    Event: (globalThis as any).Event,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    localStorage: (globalThis as any).localStorage,
    navigator: (globalThis as any).navigator,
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
        arr.filter(item => !(item.fn === fn && item.capture === capture))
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
        const listeners = [...(node.listeners.get(ev.type) || [])].filter(l => l.capture);
        for (const l of listeners) {
          l.fn.call(node, ev);
          if (ev._immediateStopped) break;
        }
      }

      if (ev.bubbles) {
        for (let i = 0; i < path.length; i++) {
          if (ev._stopped) break;
          const node = path[i];
          ev.currentTarget = node;
          const listeners = [...(node.listeners.get(ev.type) || [])].filter(l => !l.capture);
          for (const l of listeners) {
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
        const selectedOpt = this.options.find(o => o._selected);
        if (selectedOpt) return selectedOpt.value;
      }
      if (this.tagName === 'TEXTAREA' && !this._value) {
        return this._defaultValue || this.textContent;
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
      const parts = selector.split(',').map(s => s.trim()).filter(Boolean);
      return parts.some(part => {
        if (part.startsWith('.')) {
          return this._classes.has(part.slice(1));
        }
        if (part.startsWith('#')) {
          return this.getAttribute('id') === part.slice(1);
        }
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
        if (!baseTag) return false;
        return this.tagName === baseTag;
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
    click() {
      this.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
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
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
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
        arr.filter(item => !(item.fn === fn && item.capture === capture))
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
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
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
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async () => {} } },
    });
  } catch {
    // Ignore if navigator is non-configurable in this Node runtime
  }

  function findElements(root: MockNode, pred: (el: MockElement) => boolean): MockElement[] {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  }

  const getReactProps = (el: MockElement): Record<string, any> => {
    const key = Object.keys(el).find(k => k.startsWith('__reactProps$'));
    return key ? (el as any)[key] : {};
  };

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    });
  }

  async function triggerReactChange(el: MockElement, nextValueOrChecked: string | boolean) {
    await act(async () => {
      const props = getReactProps(el);
      if (typeof nextValueOrChecked === 'boolean') {
        el.checked = nextValueOrChecked;
        if (typeof props.onChange === 'function') {
          props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
        } else {
          el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
        }
      } else {
        el.value = String(nextValueOrChecked);
        if (typeof props.onChange === 'function') {
          props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
        } else {
          el.dispatchEvent(new MockEvent('input', { bubbles: true, cancelable: true }));
          el.dispatchEvent(new MockEvent('change', { bubbles: true, cancelable: true }));
        }
      }
    });
  }

  return {
    document: doc,
    localStorage: mockLocalStorage,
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

function mountAppTree() {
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

function findFirstTag(node: any, tagName: string): any {
  if (!node) return null;
  if (node.tagName === tagName) return node;
  for (const child of node.childNodes || []) {
    const found = findFirstTag(child, tagName);
    if (found) return found;
  }
  return null;
}

function parseArabicCountFromRow(rowEl: any, symbol: string): number {
  const strongEl = findFirstTag(rowEl, 'STRONG');
  const txt = (strongEl?.textContent || '').trim();
  assert.ok(
    /^[\d,]+$/.test(txt),
    `Expected numeric frequency in <strong> for "${symbol}", got: "${txt}" (row: ${rowEl?.textContent || ''})`
  );
  return Number(txt.replace(/,/g, ''));
}

describe('Minimalist Level 1 Redesign & Unified Assignment/Results Verification', () => {
  test('1. Level 1 renders strictly 2 primary standards, hides custom/researcher presets & hash, and syncs bidirectionally with GlobalStandardsSwitcher', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountAppTree());
      });

      // Exactly 2 radio options in Level 1: المعيار الافتراضي & معيار بدون تنقيط
      const radioOptions = env.findElements(
        container,
        el => el.getAttribute('role') === 'radio'
      );
      assert.equal(radioOptions.length, 2, 'Level 1 must expose strictly 2 counting standards');
      assert.ok(radioOptions[0].textContent.includes('المعيار الافتراضي'));
      assert.ok(radioOptions[1].textContent.includes('معيار بدون تنقيط'));
      assert.equal(radioOptions[0].getAttribute('aria-checked'), 'true');
      assert.equal(radioOptions[1].getAttribute('aria-checked'), 'false');

      // Other researcher presets, collapsible options, and technical hash must NOT appear in Level 1
      assert.equal(container.textContent.includes(BASELINE_STANDARD_PROFILE.hash), false);
      assert.equal(container.textContent.includes('إفراد الهمزة على السطر'), false);
      assert.equal(container.textContent.includes('خيارات إضافية للتخصيص'), false);
      assert.equal(container.textContent.includes('تجزئة الكلمات'), false);

      // Select معيار بدون تنقيط and verify immediate update + GlobalStandardsSwitcher sync
      await env.clickElement(radioOptions[1]);
      assert.equal(radioOptions[1].getAttribute('aria-checked'), 'true');
      assert.equal(radioOptions[0].getAttribute('aria-checked'), 'false');
      assert.ok(container.textContent.includes('رسم المصحف العتيق')); // GlobalStandardsSwitcher synced!
      assert.ok(container.textContent.includes('18 فئة')); // 18 terminal categories in dotless preset
      assert.ok(
        env.findElements(container, el => el.getAttribute('data-category-row') === 'baa_dotless').length === 1,
        'Unified table must immediately display dotless category ٮ'
      );

      // Live preview updates immediately on معيار بدون تنقيط with 'لَا إِلَٰهَ' (because laam_alif is enabled)
      const previewInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'نص المعاينة الفورية'
      )[0];
      assert.ok(previewInput);
      await env.triggerReactChange(previewInput, 'لَا إِلَٰهَ');
      assert.ok(container.textContent.includes('-1'), 'Laam-Alif under dotless standard produces diff -1');

      // Bidirectional sync: open minimalist GlobalStandardsSwitcher dropdown, switch back to المعيار الافتراضي and toggle Laam-Alif
      const switcherBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'التبديل بين معايير العد الإحصائي'
      )[0];
      await env.clickElement(switcherBtn);
      const baselineInSwitcherBtn = env.findElements(
        env.document.body,
        el => el.tagName === 'BUTTON' && el.getAttribute('role') !== 'switch' && el.textContent.includes('المعيار الافتراضي')
      )[0];
      assert.ok(baselineInSwitcherBtn);
      await env.clickElement(baselineInSwitcherBtn);

      assert.equal(radioOptions[0].getAttribute('aria-checked'), 'true');
      assert.equal(radioOptions[1].getAttribute('aria-checked'), 'false');
      assert.ok(container.textContent.includes('28 فئة'));

      // Toggle Laam-Alif ON from GlobalStandardsSwitcher and verify Unified Table + Lab switch sync immediately
      await env.clickElement(switcherBtn);
      const switcherLaamSwitch = env.findElements(
        env.document.body,
        el => el.tagName === 'BUTTON' && el.getAttribute('role') === 'switch' && el.getAttribute('aria-label')?.includes('اللام ألف')
      )[0];
      assert.ok(switcherLaamSwitch);
      assert.equal(switcherLaamSwitch.getAttribute('aria-checked'), 'false');
      await env.clickElement(switcherLaamSwitch);
      assert.equal(switcherLaamSwitch.getAttribute('aria-checked'), 'true');

      assert.ok(container.textContent.includes('29 فئة'));
      assert.ok(
        env.findElements(container, el => el.getAttribute('data-category-row') === 'laam_alif').length === 1,
        'Unified table must reflect Laam-Alif toggled in GlobalStandardsSwitcher'
      );

      // Toggle Laam-Alif back OFF via the direct switch inside Level 1 Lab
      const labLaamSwitch = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('role') === 'switch' && el.getAttribute('aria-label')?.includes('اللام ألف')
      )[0];
      assert.ok(labLaamSwitch);
      assert.equal(labLaamSwitch.getAttribute('aria-checked'), 'true');
      await env.clickElement(labLaamSwitch);
      assert.equal(labLaamSwitch.getAttribute('aria-checked'), 'false');
      assert.ok(container.textContent.includes('28 فئة'));

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('2. Unified Table Proof: direct letter reassignment inside results table shifts source/target counts equally, preserves grand total, and supports search/sort/batch/Surah modal', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountAppTree());
      });

      // Baseline rows for ت (taa, holding ت and ة), ه (haa), ا (alif), ب (baa)
      const taaRowBefore = env.findElements(container, el => el.getAttribute('data-category-row') === 'taa')[0];
      const haaRowBefore = env.findElements(container, el => el.getAttribute('data-category-row') === 'haa')[0];
      const alifRowBefore = env.findElements(container, el => el.getAttribute('data-category-row') === 'alif')[0];
      const baaRowBefore = env.findElements(container, el => el.getAttribute('data-category-row') === 'baa')[0];
      assert.ok(taaRowBefore && haaRowBefore && alifRowBefore && baaRowBefore);

      const taaBeforeCount = parseArabicCountFromRow(taaRowBefore, 'ت');
      const haaBeforeCount = parseArabicCountFromRow(haaRowBefore, 'ه');
      const alifBeforeCount = parseArabicCountFromRow(alifRowBefore, 'ا');
      const baaBeforeCount = parseArabicCountFromRow(baaRowBefore, 'ب');
      assert.ok(taaBeforeCount > 0 && haaBeforeCount > 0 && alifBeforeCount > 0 && baaBeforeCount > 0);

      const totalMatchBefore = container.textContent.match(/الإجمالي في المصحف \([^)]+\)\s*([\d,]+)\s*وحدة/);
      assert.ok(totalMatchBefore, 'Unified table summary footer must display grand total');
      const grandTotalBefore = Number(totalMatchBefore[1].replace(/,/g, ''));
      assert.ok(grandTotalBefore > 300000);

      // Reassign التاء المربوطة (ة) directly from row 'taa' to 'haa'
      const taaMarbutaSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد حرف تاء مربوطة'
      )[0];
      assert.ok(taaMarbutaSelect, 'Taa Marbuta selector must render directly inside unified table');
      await env.triggerReactChange(taaMarbutaSelect, 'haa');

      const taaRowAfter = env.findElements(container, el => el.getAttribute('data-category-row') === 'taa')[0];
      const haaRowAfter = env.findElements(container, el => el.getAttribute('data-category-row') === 'haa')[0];
      const taaAfterCount = parseArabicCountFromRow(taaRowAfter, 'ت');
      const haaAfterCount = parseArabicCountFromRow(haaRowAfter, 'ه');

      const deltaOut = taaBeforeCount - taaAfterCount;
      const deltaIn = haaAfterCount - haaBeforeCount;
      assert.ok(deltaOut > 0, `taa row count must decrease after moving ة out (was ${taaBeforeCount}, now ${taaAfterCount})`);
      assert.equal(deltaIn, deltaOut, `haa row must rise by exact occurrences of ة (${deltaOut}), got ${deltaIn}`);
      assert.ok(
        haaRowAfter.textContent.includes('تاء مربوطة'),
        'Moved letter ة must now appear inside receiving category row ه'
      );

      const totalMatchAfter = container.textContent.match(/الإجمالي في المصحف \([^)]+\)\s*([\d,]+)\s*وحدة/);
      assert.ok(totalMatchAfter);
      assert.equal(
        Number(totalMatchAfter[1].replace(/,/g, '')),
        grandTotalBefore,
        'Grand total across all categories must be conserved identically after moving letter'
      );

      // Single-click reset button directly inside receiving row ه restores ة -> تاء
      const resetTaaMarbutaBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'استعادة حرف تاء مربوطة'
      )[0];
      assert.ok(resetTaaMarbutaBtn);
      await env.clickElement(resetTaaMarbutaBtn);

      const taaRowRestored = env.findElements(container, el => el.getAttribute('data-category-row') === 'taa')[0];
      const haaRowRestored = env.findElements(container, el => el.getAttribute('data-category-row') === 'haa')[0];
      assert.equal(parseArabicCountFromRow(taaRowRestored, 'ت'), taaBeforeCount);
      assert.equal(parseArabicCountFromRow(haaRowRestored, 'ه'), haaBeforeCount);

      // Verify ascending sort puts rarest letter ظ first
      const sortSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'ترتيب النتائج'
      )[0];
      await env.triggerReactChange(sortSelect, 'count_asc');
      const allRowsAfterSort = env.findElements(container, el => Boolean(el.getAttribute('data-category-row')));
      assert.equal(allRowsAfterSort[0].getAttribute('data-category-row'), 'zaa_heavy');

      // Verify unified search filters by assigned letter name (باء -> shows baa row)
      const searchInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'تصفية النتائج'
      )[0];
      await env.triggerReactChange(searchInput, 'باء');
      const filteredRows = env.findElements(container, el => Boolean(el.getAttribute('data-category-row')));
      assert.equal(filteredRows.length, 1);
      assert.equal(filteredRows[0].getAttribute('data-category-row'), 'baa');

      // Batch selection & batch assign directly in unified table: select ب -> move to alif -> verify alif count rises by exact baaBeforeCount
      const baCheck = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'تحديد حرف باء'
      )[0];
      await env.clickElement(baCheck);
      const batchSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد الحروف المحددة إلى فئة'
      )[0];
      await env.triggerReactChange(batchSelect, 'alif');
      await env.triggerReactChange(searchInput, '');

      const alifRowMerged = env.findElements(container, el => el.getAttribute('data-category-row') === 'alif')[0];
      assert.ok(alifRowMerged.textContent.includes('باء'));
      assert.equal(parseArabicCountFromRow(alifRowMerged, 'ا'), alifBeforeCount + baaBeforeCount);

      // Switch to Surahs (114) view and open SurahDetailModal for Al-Fatiha
      const surahsModeBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('السور (114)')
      )[0];
      await env.clickElement(surahsModeBtn);
      await env.triggerReactChange(searchInput, 'الفاتحة');
      const fatihaBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('1.') && el.textContent.includes('مكية')
      )[0];
      assert.ok(fatihaBtn);
      await env.clickElement(fatihaBtn);
      const surahModal = env.findElements(env.document.body, el => el.getAttribute('role') === 'dialog')[0];
      assert.ok(surahModal && surahModal.textContent.includes('139'));
      const closeModalBtn = env.findElements(
        surahModal,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'إغلاق تفاصيل السورة'
      )[0];
      await env.clickElement(closeModalBtn);

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('3. Level 2 Researcher Workspace preserves all advanced presets, letter batch/details, 10 hamza forms, subletters, words, categories, and JSON import/export', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountAppTree());
      });

      // Enter Level 2 Researcher Settings Workspace
      const advBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      assert.ok(advBtn);
      await env.clickElement(advBtn);

      // Presets tab: verify all built-ins exist and explicit named custom standard creation works
      assert.ok(container.textContent.includes('معيار الهمزة المستقلة'));
      const createBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إنشاء معيار مخصص')
      )[0];
      assert.ok(createBtn, 'Explicit create custom standard button must render');
      await env.clickElement(createBtn);

      const createModal = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog' && el.getAttribute('aria-label') === 'إنشاء معيار مخصص'
      )[0];
      assert.ok(createModal, 'Create custom standard modal must open');
      const nameInput = env.findElements(
        createModal,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'اسم المعيار المخصص'
      )[0];
      assert.ok(nameInput);
      await env.triggerReactChange(nameInput, 'معيار اختبار الباحث');
      const submitCreateBtn = env.findElements(
        createModal,
        el => el.tagName === 'BUTTON' && el.textContent.includes('حفظ المعيار المخصص')
      )[0];
      await env.clickElement(submitCreateBtn);
      assert.ok(container.textContent.includes('معيار اختبار الباحث'));

      // Letters Assignment tab
      const lettersTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'إسناد الحروف والفئات'
      )[0];
      await env.clickElement(lettersTab);

      const baSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد حرف باء'
      )[0];
      await env.triggerReactChange(baSelect, 'alif');
      assert.ok(container.textContent.includes('معدّل'));

      const baDetailsBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'تفاصيل حرف باء'
      )[0];
      await env.clickElement(baDetailsBtn);
      assert.ok(container.textContent.includes('U+0628'));

      const baCheck = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'تحديد حرف باء'
      )[0];
      await env.clickElement(baCheck);
      const batchResetBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('استعادة المحدد')
      )[0];
      await env.clickElement(batchResetBtn);
      assert.equal(baSelect.value, 'baa');

      // 10 Hamza forms tab
      const hamzaTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'الهمزات والألفات'
      )[0];
      await env.clickElement(hamzaTab);
      const hamzaRows = env.findElements(container, el => el.tagName === 'TBODY')[0]?.childNodes || [];
      assert.equal(hamzaRows.length, 10);

      // Subletters tab
      const sublettersTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'الحروف الفرعية والرسم'
      )[0];
      await env.clickElement(sublettersTab);
      const taaMarbutaSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'قاعدة التاء المربوطة'
      )[0];
      await env.triggerReactChange(taaMarbutaSelect, 'haa');
      assert.equal(taaMarbutaSelect.value, 'haa');

      // Word Tokenization tab
      const wordsTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'تجزئة الكلمات'
      )[0];
      await env.clickElement(wordsTab);
      const radios = env.findElements(container, el => el.tagName === 'INPUT' && el.type === 'radio');
      assert.equal(radios.length, 3);
      await env.triggerReactChange(radios[2], true);
      assert.ok(container.textContent.includes('فصل اللواصق'));

      // JSON Import / Export tab
      const jsonTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'استيراد وتصدير'
      )[0];
      await env.clickElement(jsonTab);
      const jsonArea = env.findElements(container, el => el.tagName === 'TEXTAREA')[0];
      assert.ok(jsonArea && jsonArea.value.includes('custom_std_'));

      const parsedJson = JSON.parse(jsonArea.value);
      parsedJson.name = 'معيار مستورد بالاختبار';
      await env.triggerReactChange(jsonArea, JSON.stringify(parsedJson));

      const importBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('التحقق من ملف JSON وتفعيله')
      )[0];
      await env.clickElement(importBtn);
      assert.ok(container.textContent.includes('تم استيراد المعيار وتفعيله بنجاح'));

      // Verify custom profile deletion requires confirmation and deletes cleanly
      const presetsTab = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'إدارة المعايير'
      )[0];
      await env.clickElement(presetsTab);
      const deleteImportedBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'حذف معيار مستورد بالاختبار'
      )[0];
      assert.ok(deleteImportedBtn);
      await env.clickElement(deleteImportedBtn);
      assert.ok(container.textContent.includes('معيار مستورد بالاختبار'), 'First click must require delete confirmation');
      const confirmDeleteBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'تأكيد الحذف'
      )[0];
      assert.ok(confirmDeleteBtn, 'Confirm delete button must appear');
      await env.clickElement(confirmDeleteBtn);
      assert.equal(container.textContent.includes('معيار مستورد بالاختبار'), false);

      const storedAfter = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.ok(storedAfter.activeProfileId);

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });
});
