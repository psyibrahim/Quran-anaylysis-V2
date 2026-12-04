/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Verification Suite for Chained (Transitive) Letter Assignment Visualization
 * in UnifiedCategoryTable:
 * 1. Direct reassignment renders clear origin -> terminal badge chain.
 * 2. Multi-hop chained reassignment renders the complete chain without hiding
 *    intermediate nodes or misrepresenting the direct <select> assignment.
 * 3. Long chains (4+ nodes) and inherited subletter chains render all hops with
 *    flex-wrap and zero horizontal scroll/clipping.
 * 4. Modifying or restoring any link (head, middle, or tail) updates all affected
 *    chains and row placements immediately.
 * 5. Category counts, percentages, grand total conservation (325,754), and
 *    resolveTerminalCategory remain completely unaltered.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';
import { resolveTerminalCategory } from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';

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
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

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

    contains(node: any): boolean {
      if (node === this) return true;
      for (const c of this.childNodes) {
        if (c.contains && c.contains(node)) return true;
      }
      return false;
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
        arr.filter((l) => !(l.fn === fn && l.capture === capture))
      );
    }

    dispatchEvent(evt: any) {
      evt.target = evt.target || this;
      const path: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        path.unshift(cur);
        cur = cur.parentNode;
      }
      if (this.ownerDocument) path.unshift(this.ownerDocument);
      for (const node of path) {
        if (evt._stopped) break;
        evt.currentTarget = node;
        for (const l of [...(node.listeners.get(evt.type) || [])]) {
          if (l.capture) l.fn.call(node, evt);
        }
      }
      for (let i = path.length - 1; i >= 0; i--) {
        if (evt._stopped) break;
        const node = path[i];
        evt.currentTarget = node;
        for (const l of [...(node.listeners.get(evt.type) || [])]) {
          if (!l.capture) l.fn.call(node, evt);
        }
        if (!evt.bubbles) break;
      }
      return !evt.defaultPrevented;
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, string> = {};
    _value = '';
    _selected = false;
    _defaultSelected = false;
    _checked = false;
    type = '';
    classSet = new Set<string>();
    classList = {
      add: (...cls: string[]) => cls.forEach((c) => this.classSet.add(c)),
      remove: (...cls: string[]) => cls.forEach((c) => this.classSet.delete(c)),
      contains: (c: string) => this.classSet.has(c),
    };

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get selected() {
      return this._selected;
    }
    set selected(v: boolean) {
      this._selected = Boolean(v);
    }
    get defaultSelected() {
      return this._defaultSelected;
    }
    set defaultSelected(v: boolean) {
      this._defaultSelected = Boolean(v);
    }

    get value(): string {
      if (this.tagName === 'SELECT') {
        const selectedOpt = this.options.find((o) => o.selected);
        if (selectedOpt) return selectedOpt.value;
        return this._value || this.options[0]?.value || '';
      }
      if (this.tagName === 'OPTION' && !this._value) {
        return this.textContent;
      }
      return this._value;
    }
    set value(v: string) {
      const next = v === undefined || v === null ? '' : String(v);
      this._value = next;
      if (this.tagName === 'SELECT') {
        for (const opt of this.options) {
          opt.selected = opt.value === next;
        }
      }
    }
    get checked() {
      return this._checked;
    }
    set checked(v: boolean) {
      this._checked = Boolean(v);
    }
    get className() {
      return Array.from(this.classSet).join(' ');
    }
    set className(val: string) {
      this.classSet = new Set(String(val || '').split(/\s+/).filter(Boolean));
    }

    get options(): MockElement[] {
      if (this.tagName !== 'SELECT') return [];
      const found: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c instanceof MockElement && c.tagName === 'OPTION') found.push(c);
          walk(c);
        }
      };
      walk(this);
      return found;
    }

    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === 'class') this.className = v;
      if (k === 'value') this._value = String(v);
      if (k === 'type') this.type = String(v);
      if (k === 'selected') this._selected = true;
    }

    getAttribute(k: string) {
      if (k === 'class') return this.className;
      return this.attributes.get(k) ?? null;
    }

    removeAttribute(k: string) {
      this.attributes.delete(k);
    }

    focus() {
      if (this.ownerDocument) this.ownerDocument.activeElement = this;
    }

    scrollIntoView() {}

    querySelectorAll(selector: string): MockElement[] {
      const results: MockElement[] = [];
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      const walk = (node: MockNode) => {
        for (const c of node.childNodes) {
          if (c instanceof MockElement) {
            const matched = parts.some((part) => {
              if (part.startsWith('#')) return c.getAttribute('id') === part.slice(1);
              const m = part.match(/^([a-z0-9*_-]+)?\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/i);
              if (m) {
                if (m[1] && m[1] !== '*' && c.tagName !== m[1].toUpperCase()) return false;
                const val = c.getAttribute(m[2]);
                return m[3] === undefined ? val !== null : val === m[3];
              }
              return c.tagName === part.split(':')[0].toUpperCase();
            });
            if (matched) results.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return results;
    }

    querySelector(selector: string) {
      return this.querySelectorAll(selector)[0] || null;
    }

    getBoundingClientRect() {
      return { top: 8, left: 20, bottom: 44, right: 160, width: 140, height: 36, x: 20, y: 8 };
    }
  }

  class MockHTMLInputElement extends MockElement {}
  class MockHTMLSelectElement extends MockElement {}
  class MockHTMLTextAreaElement extends MockElement {}
  class MockHTMLIFrameElement extends MockElement {}

  class MockEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented = false;
    _stopped = false;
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
  }

  const doc: any = new MockNode(9, '#document');
  doc.activeElement = null;
  doc.createElement = (tag: string) => {
    const upper = tag.toUpperCase();
    const el =
      upper === 'INPUT'
        ? new MockHTMLInputElement(tag)
        : upper === 'SELECT'
          ? new MockHTMLSelectElement(tag)
          : upper === 'TEXTAREA'
            ? new MockHTMLTextAreaElement(tag)
            : upper === 'IFRAME'
              ? new MockHTMLIFrameElement(tag)
              : new MockElement(tag);
    el.ownerDocument = doc;
    return el;
  };
  doc.createElementNS = (_ns: string, tag: string) => {
    const el = new MockElement(tag);
    el.ownerDocument = doc;
    return el;
  };
  doc.createTextNode = (text: string) => {
    const n = new MockNode(3, '#text');
    n.nodeValue = String(text);
    n.ownerDocument = doc;
    return n;
  };
  doc.createComment = (text: string) => {
    const n = new MockNode(8, '#comment');
    n.nodeValue = String(text);
    n.ownerDocument = doc;
    return n;
  };
  doc.documentElement = new MockElement('html');
  doc.documentElement.ownerDocument = doc;
  doc.documentElement.setAttribute('dir', 'rtl');
  doc.head = new MockElement('head');
  doc.head.ownerDocument = doc;
  doc.body = new MockElement('body');
  doc.body.ownerDocument = doc;
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.getElementById = (id: string) => doc.documentElement.querySelector(`[id="${id}"]`);
  doc.querySelector = (sel: string) => doc.documentElement.querySelector(sel);
  doc.querySelectorAll = (sel: string) => doc.documentElement.querySelectorAll(sel);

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
    innerWidth: 1280,
    innerHeight: 800,
    navigator: {
      userAgent: 'Chrome/120.0.0.0',
      clipboard: { writeText: async () => {} },
    },
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    Event: MockEvent,
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ direction: 'rtl', getPropertyValue: () => '' }),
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
  (globalThis as any).HTMLInputElement = MockHTMLInputElement;
  (globalThis as any).HTMLSelectElement = MockHTMLSelectElement;
  (globalThis as any).HTMLTextAreaElement = MockHTMLTextAreaElement;
  (globalThis as any).HTMLIFrameElement = MockHTMLIFrameElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).Event = MockEvent;
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).requestAnimationFrame = (cb: Function) => setTimeout(cb, 0);
  (globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id);
  (globalThis as any).localStorage = mockLocalStorage;

  const findElements = (root: MockNode, predicate: (el: MockElement) => boolean): MockElement[] => {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && predicate(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  };

  const clickElement = async (el: MockElement) => {
    await act(async () => {
      el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    });
  };

  const triggerReactChange = async (el: MockElement, nextVal: string) => {
    await act(async () => {
      el.value = nextVal;
      const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
      const props = key ? (el as any)[key] : {};
      if (typeof props.onChange === 'function') {
        props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
      }
    });
  };

  return {
    document: doc,
    findElements,
    clickElement,
    triggerReactChange,
    restore() {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
    },
  };
}

function findFirstTag(node: any, tagName: string): any | null {
  if (!node) return null;
  if (node.tagName === tagName) return node;
  for (const child of node.childNodes || []) {
    const found = findFirstTag(child, tagName);
    if (found) return found;
  }
  return null;
}

function parseRowCount(container: any, findElements: any, categoryId: string): number {
  const row = findElements(container, (el: any) => el.getAttribute('data-category-row') === categoryId)[0];
  assert.ok(row, `Row "${categoryId}" must exist in UnifiedCategoryTable`);
  const strongEl = findFirstTag(row, 'STRONG');
  const txt = (strongEl?.textContent || '').trim();
  return Number(txt.replace(/,/g, ''));
}

function readRenderedChain(container: any, findElements: any, letterCode: string) {
  const chainBox = findElements(
    container,
    (el: any) => el.getAttribute('data-assignment-chain') === letterCode
  )[0];
  if (!chainBox) return null;

  const nodes = findElements(chainBox, (el: any) => el.getAttribute('data-chain-role') !== null).map(
    (el: any) => ({
      role: el.getAttribute('data-chain-role'),
      text: el.textContent.trim(),
      title: el.getAttribute('title') || '',
    })
  );

  let row: any = chainBox.parentNode;
  while (row && typeof row.getAttribute === 'function' && !row.getAttribute('data-category-row')) {
    row = row.parentNode;
  }

  return {
    chainBox,
    className: chainBox.className,
    ariaLabel: chainBox.getAttribute('aria-label') || '',
    rowCategoryId: row?.getAttribute?.('data-category-row') || null,
    nodes,
  };
}

describe('UnifiedCategoryTable Transitive Chain Visualization', () => {
  test('1. Direct assignment, 2-hop chain, 4+ node chain, subletter propagation, live updates, and frequency integrity', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;
    let latestCorpusCtx: ReturnType<typeof useQuranCorpus> | null = null;
    const CtxSpy: React.FC = () => {
      latestCtx = useStatisticalStandards();
      latestCorpusCtx = useQuranCorpus();
      return null;
    };

    const getEffectiveTotalUnits = () => {
      assert.ok(latestCtx && latestCorpusCtx);
      const effective = getEffectiveSurahsAndStats(
        latestCorpusCtx.corpus,
        latestCorpusCtx.surahs,
        latestCorpusCtx.letterStats,
        latestCtx.activeProfile
      );
      return Object.values(effective.letterStats.globalStats).reduce(
        (sum, s: any) => sum + (s?.totalOccurrences || 0),
        0
      );
    };

    try {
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
                  React.createElement(CtxSpy),
                  React.createElement(StatisticalStandardsLab)
                )
              )
            )
          )
        );
      });

      assert.ok(latestCtx, 'StatisticalStandardsContext must be mounted');

      const baseBaa = parseRowCount(container, env.findElements, 'baa');
      const baseTaa = parseRowCount(container, env.findElements, 'taa');
      const baseHaa = parseRowCount(container, env.findElements, 'haa_pure');
      const baseJeem = parseRowCount(container, env.findElements, 'jeem');
      const baseKhaa = parseRowCount(container, env.findElements, 'khaa');
      const baseTotal = getEffectiveTotalUnits();
      assert.equal(baseTotal, 325754, 'Baseline Quran total must be 325,754');

      // Initially, unmodified letters should not show a modification chain
      assert.equal(readRenderedChain(container, env.findElements, 'ب'), null);

      const getSelect = (letterLabel: string) => {
        const el = env.findElements(
          container,
          (n) => n.tagName === 'SELECT' && n.getAttribute('aria-label') === `إسناد حرف ${letterLabel}`
        )[0];
        assert.ok(el, `Select control for ${letterLabel} must exist`);
        return el;
      };

      // Step 1: Direct assignment: ب -> ح (haa_pure)
      await env.triggerReactChange(getSelect('باء'), 'haa_pure');

      const directChain = readRenderedChain(container, env.findElements, 'ب');
      assert.ok(directChain, 'Direct modification must render chain box for ب');
      assert.equal(directChain.rowCategoryId, 'haa_pure', 'ب must move to row haa_pure');
      assert.equal(getSelect('باء').value, 'haa_pure', 'Direct <select> value for ب stays haa_pure');
      assert.deepEqual(
        directChain.nodes.map((n) => n.role),
        ['origin', 'terminal'],
        'Direct reassignment distinguishes origin and terminal roles'
      );
      assert.ok(directChain.nodes[0].text.includes('ب') && directChain.nodes[0].text.includes('الأصل'));
      assert.ok(directChain.nodes[1].text.includes('ح') && directChain.nodes[1].text.includes('الفئة النهائية'));
      assert.ok(directChain.ariaLabel.includes('ب (باء) ← ح (حاء)'));
      assert.equal(parseRowCount(container, env.findElements, 'haa_pure'), baseBaa + baseHaa);
      assert.equal(getEffectiveTotalUnits(), baseTotal);

      // Step 2: 2-level transitive chain: ح -> ج (jeem), so ب -> ح -> ج
      await env.triggerReactChange(getSelect('حاء'), 'jeem');

      const chain2 = readRenderedChain(container, env.findElements, 'ب');
      assert.ok(chain2, 'Chained assignment must render chain box for ب');
      assert.equal(chain2.rowCategoryId, 'jeem', 'ب must reside in terminal row jeem');
      assert.equal(
        getSelect('باء').value,
        'haa_pure',
        'Direct <select> for ب must STILL show haa_pure (direct assignment), NOT jeem'
      );
      assert.deepEqual(
        chain2.nodes.map((n) => n.role),
        ['origin', 'direct', 'terminal'],
        '2-hop chain must distinguish origin -> direct -> terminal'
      );
      assert.ok(chain2.nodes[0].text.includes('ب') && chain2.nodes[0].text.includes('الأصل'));
      assert.ok(chain2.nodes[1].text.includes('ح') && chain2.nodes[1].text.includes('مباشر'));
      assert.ok(chain2.nodes[2].text.includes('ج') && chain2.nodes[2].text.includes('الفئة النهائية'));
      assert.ok(chain2.ariaLabel.includes('ب (باء) ← ح (حاء) ← ج (جيم)'));
      assert.ok(chain2.ariaLabel.includes('الفئة النهائية: جيم'));

      // Verify engine alignment and exact sum without double counting
      const engineRes2 = resolveTerminalCategory('ب', latestCtx!.activeProfile);
      assert.equal(engineRes2.terminalCategoryId, 'jeem');
      assert.equal(engineRes2.isChained, true);
      assert.deepEqual(engineRes2.chain, ['ب', 'haa_pure', 'jeem']);
      assert.equal(parseRowCount(container, env.findElements, 'jeem'), baseBaa + baseHaa + baseJeem);
      assert.equal(getEffectiveTotalUnits(), baseTotal);

      // Rows baa and haa_pure are no longer terminal categories
      assert.equal(
        env.findElements(container, (el) => el.getAttribute('data-category-row') === 'baa').length,
        0
      );
      assert.equal(
        env.findElements(container, (el) => el.getAttribute('data-category-row') === 'haa_pure').length,
        0
      );

      // Step 3: 4-node long chain: ب -> ت -> ح -> ج (plus inherited subletter ة -> ت -> ح -> ج)
      await env.triggerReactChange(getSelect('باء'), 'taa');
      await env.triggerReactChange(getSelect('تاء'), 'haa_pure');

      const chain4 = readRenderedChain(container, env.findElements, 'ب');
      assert.ok(chain4, '4-node chain must render for ب');
      assert.equal(chain4.rowCategoryId, 'jeem');
      assert.equal(getSelect('باء').value, 'taa');
      assert.deepEqual(
        chain4.nodes.map((n) => n.role),
        ['origin', 'direct', 'intermediate', 'terminal'],
        '4-node chain renders origin -> direct -> intermediate -> terminal without hiding intermediate hops'
      );
      assert.ok(chain4.nodes[0].text.includes('ب') && chain4.nodes[0].text.includes('الأصل'));
      assert.ok(chain4.nodes[1].text.includes('ت') && chain4.nodes[1].text.includes('مباشر'));
      assert.ok(chain4.nodes[2].text.includes('ح') && chain4.nodes[2].text.includes('وسيط'));
      assert.ok(chain4.nodes[3].text.includes('ج') && chain4.nodes[3].text.includes('الفئة النهائية'));

      // Verify responsive wrapping and zero inner horizontal scrollbar / clipping
      assert.ok(chain4.className.includes('flex-wrap'), 'Chain container must allow flex-wrap');
      assert.equal(chain4.className.includes('overflow-x-auto'), false, 'No inner horizontal scroll');
      assert.equal(chain4.className.includes('overflow-hidden'), false, 'Do not clip long chains');
      assert.equal(chain4.className.includes('truncate'), false, 'Do not truncate chains');

      // Subletter ة defaults directly to taa; when taa chains further, ة also displays its full transitive chain
      const taaMarbutaChain = readRenderedChain(container, env.findElements, 'ة');
      assert.ok(taaMarbutaChain, 'Unmodified subletter ة must show inherited chain when ت is chained');
      assert.equal(taaMarbutaChain.rowCategoryId, 'jeem');
      assert.equal(getSelect('تاء مربوطة').value, 'taa');
      assert.deepEqual(
        taaMarbutaChain.nodes.map((n) => n.role),
        ['origin', 'direct', 'intermediate', 'terminal']
      );
      assert.ok(taaMarbutaChain.nodes[0].text.includes('ة'));
      assert.ok(taaMarbutaChain.nodes[1].text.includes('ت'));
      assert.ok(taaMarbutaChain.nodes[2].text.includes('ح'));
      assert.ok(taaMarbutaChain.nodes[3].text.includes('ج'));

      assert.equal(
        parseRowCount(container, env.findElements, 'jeem'),
        baseBaa + baseTaa + baseHaa + baseJeem
      );
      assert.equal(getEffectiveTotalUnits(), baseTotal);

      // Step 4A: Immediate update when terminal link is forwarded: ج -> خ (5-node chain)
      await env.triggerReactChange(getSelect('جيم'), 'khaa');

      const chain5 = readRenderedChain(container, env.findElements, 'ب');
      assert.ok(chain5);
      assert.equal(chain5.rowCategoryId, 'khaa');
      assert.deepEqual(
        chain5.nodes.map((n) => n.role),
        ['origin', 'direct', 'intermediate', 'intermediate', 'terminal'],
        '5-node chain preserves all intermediate steps'
      );
      assert.ok(chain5.nodes[0].text.includes('ب'));
      assert.ok(chain5.nodes[1].text.includes('ت'));
      assert.ok(chain5.nodes[2].text.includes('ح'));
      assert.ok(chain5.nodes[3].text.includes('ج'));
      assert.ok(chain5.nodes[4].text.includes('خ') && chain5.nodes[4].text.includes('الفئة النهائية'));
      assert.equal(
        parseRowCount(container, env.findElements, 'khaa'),
        baseBaa + baseTaa + baseHaa + baseJeem + baseKhaa
      );
      assert.equal(getEffectiveTotalUnits(), baseTotal);

      // Step 4B: Immediate update when middle link (ح) is restored to default (haa_pure)
      const resetHaaBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'استعادة حرف حاء'
      )[0];
      assert.ok(resetHaaBtn, 'Reset button for middle link حاء must exist');
      await env.clickElement(resetHaaBtn);

      const shortenedChain = readRenderedChain(container, env.findElements, 'ب');
      assert.ok(shortenedChain);
      assert.equal(
        shortenedChain.rowCategoryId,
        'haa_pure',
        'Restoring middle link ح immediately stops chain at haa_pure'
      );
      assert.deepEqual(
        shortenedChain.nodes.map((n) => n.role),
        ['origin', 'direct', 'terminal']
      );
      assert.ok(shortenedChain.nodes[0].text.includes('ب'));
      assert.ok(shortenedChain.nodes[1].text.includes('ت'));
      assert.ok(shortenedChain.nodes[2].text.includes('ح') && shortenedChain.nodes[2].text.includes('الفئة النهائية'));
      assert.equal(shortenedChain.ariaLabel.includes('ج'), false);
      assert.equal(shortenedChain.ariaLabel.includes('خ'), false);

      assert.equal(
        parseRowCount(container, env.findElements, 'haa_pure'),
        baseBaa + baseTaa + baseHaa
      );
      assert.equal(parseRowCount(container, env.findElements, 'khaa'), baseJeem + baseKhaa);
      assert.equal(getEffectiveTotalUnits(), baseTotal);
      assert.ok(container.textContent.includes('325,754 وحدة'));
    } finally {
      await act(async () => {
        root.unmount();
      });
      await new Promise((resolve) => setTimeout(resolve, 10));
      env.restore();
    }
  });
});
