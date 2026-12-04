/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Verification Suite for:
 * - Minimalist GlobalStandardsSwitcher redesign (active standard name + type, Laam-Alif control, Lab link, 220% zoom)
 * - Direct Laam-Alif (لا) statistical unit control in StatisticalStandardsLab Level 1
 * - Bidirectional single-source-of-truth synchronization across Navbar, Lab Level 1, and ResearcherSettingsView
 * - Genuine statistical math effect (counts, grand total, zero loss/double-counting, sample text & Quran corpus)
 * - Per-standard persistence on switching & zero duplicate/auto-created custom profiles
 * - Preservation of all other built-in and custom counting rules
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
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { GlobalStandardsSwitcher } from '../src/components/GlobalStandardsSwitcher';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  STORAGE_KEY_STANDARDS,
  isLaamAlifRuleEnabled,
  QuranSurahCorpus,
} from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';
import { SurahData, LetterStatsData } from '../src/types';
import quranCorpusRaw from '../src/data/quranCorpus.json';
import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import letterStatsFatihahRaw from '../src/data/letterStats_fatihah.json';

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

    get value() {
      return this._value;
    }
    set value(v: string) {
      this._value = v === undefined || v === null ? '' : String(v);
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
    localStorage: mockLocalStorage,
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

function mountAppTree(
  onCtx?: (ctx: ReturnType<typeof useStatisticalStandards>) => void,
  onOpenFullLab?: () => void
) {
  const CtxSpy: React.FC = () => {
    const ctx = useStatisticalStandards();
    onCtx?.(ctx);
    return null;
  };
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
          React.createElement(CtxSpy),
          React.createElement(
            'div',
            null,
            React.createElement(GlobalStandardsSwitcher, {
              labelMode: 'full',
              onOpenFullLab: onOpenFullLab || (() => {}),
            }),
            React.createElement(StatisticalStandardsLab)
          )
        )
      )
    )
  );
}

describe('Minimalist Switcher, Lab Laam-Alif Direct Control & Single Source of Truth', () => {
  test('1. GlobalStandardsSwitcher exposes minimalist layout (active name, type, Laam-Alif toggle, Lab CTA) without long preset lists', async () => {
    const switcherSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/GlobalStandardsSwitcher.tsx'),
      'utf8'
    );
    assert.equal(switcherSrc.includes('6 معايير معتمدة'), false, 'Long 6-preset catalog header must be removed');
    assert.equal(switcherSrc.includes('المعايير المرجعية والتاريخية'), false, 'Multi-section catalog clutter must be removed');

    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    let openLabClicked = 0;
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountAppTree(undefined, () => { openLabClicked++; }));
      });

      const switcherBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'التبديل بين معايير العد الإحصائي'
      )[0];
      assert.ok(switcherBtn);
      await env.clickElement(switcherBtn);

      const menu = env.findElements(env.document.body, (el) => el.getAttribute('role') === 'menu')[0];
      assert.ok(menu, 'Dropdown menu must open');
      assert.ok(menu.textContent.includes('المعيار الافتراضي'), 'Shows active default standard name');
      assert.ok(menu.textContent.includes('افتراضي'), 'Shows active standard type "افتراضي"');
      assert.ok(menu.textContent.includes('معيار بدون تنقيط'), 'Shows primary dotless option');
      assert.ok(menu.textContent.includes('احتساب اللام ألف (لا) كوحدة إحصائية مستقلة'), 'Shows direct Laam-Alif option');
      assert.ok(menu.textContent.includes('مختبر المعايير الإحصائية'), 'Shows clear link to Lab');
      assert.equal(menu.textContent.includes('استقلال الفئات الخاصة'), false, 'Hides long secondary presets list');

      // Lab CTA opens lab callback
      const openLabBtn = env.findElements(
        menu,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('مختبر المعايير الإحصائية')
      )[0];
      assert.ok(openLabBtn);
      await env.clickElement(openLabBtn);
      assert.equal(openLabClicked, 1);

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise((r) => setTimeout(r, 10));
      env.restore();
    }
  });

  test('2. Level 1 Lab exposes Laam-Alif toggle directly without advanced settings, syncs bidirectionally with Navbar switcher, and updates math & totals immediately', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(mountAppTree((c) => { latestCtx = c; }));
      });

      // Visible directly in Level 1 (no researcher/advanced settings click needed)
      const labSwitch = env.findElements(
        container,
        (el) =>
          el.tagName === 'BUTTON' &&
          el.getAttribute('role') === 'switch' &&
          el.getAttribute('aria-label') === 'احتساب اللام ألف (لا) كوحدة إحصائية مستقلة'
      )[0];
      assert.ok(labSwitch, 'Laam-Alif toggle must be visible directly in Level 1 Lab');
      assert.equal(labSwitch.getAttribute('aria-checked'), 'false');

      // Enter preview text with Laam-Alif occurrences: لَا إِلَٰهَ إِلَّا ٱللَّهُ (12 baseline units, 2x intra-word ل+ا)
      const previewInput = env.findElements(
        container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'نص المعاينة الفورية'
      )[0];
      await env.triggerReactChange(previewInput, 'لَا إِلَٰهَ إِلَّا ٱللَّهُ');
      assert.equal(latestCtx!.analyzeText('لَا إِلَٰهَ إِلَّا ٱللَّهُ').totalUnits, 12);

      // Baseline Quran table counts before enabling Laam-Alif
      const alifBefore = parseRowCount(container, env.findElements, 'alif');
      const laamBefore = parseRowCount(container, env.findElements, 'laam');
      const baaBefore = parseRowCount(container, env.findElements, 'baa');
      assert.equal(alifBefore, 55714);
      assert.equal(laamBefore, 38102);
      assert.ok(container.textContent.includes('325,754 وحدة في المصحف'));
      assert.equal(
        env.findElements(container, (el) => el.getAttribute('data-category-row') === 'laam_alif').length,
        0
      );

      // Toggle Laam-Alif ON from top Navbar Switcher
      const switcherBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'التبديل بين معايير العد الإحصائي'
      )[0];
      await env.clickElement(switcherBtn);
      const switcherSwitch = env.findElements(
        env.document.body,
        (el) =>
          el.tagName === 'BUTTON' &&
          el.getAttribute('role') === 'switch' &&
          el.getAttribute('aria-label') === 'احتساب اللام ألف (لا) كوحدة إحصائية مستقلة'
      )[0];
      assert.ok(switcherSwitch);
      await env.clickElement(switcherSwitch);

      // Immediate bidirectional sync in Switcher + Lab + Math + Unified Table
      assert.equal(switcherSwitch.getAttribute('aria-checked'), 'true');
      assert.equal(labSwitch.getAttribute('aria-checked'), 'true');
      assert.equal(latestCtx!.isLaamAlifEnabled, true);
      assert.equal(latestCtx!.analyzeText('لَا إِلَٰهَ إِلَّا ٱللَّهُ').totalUnits, 10);
      assert.equal(latestCtx!.analyzeText('لَا إِلَٰهَ إِلَّا ٱللَّهُ').categoryCounts['laam_alif'], 2);

      const alifAfter = parseRowCount(container, env.findElements, 'alif');
      const laamAfter = parseRowCount(container, env.findElements, 'laam');
      const laamAlifCount = parseRowCount(container, env.findElements, 'laam_alif');
      const baaAfter = parseRowCount(container, env.findElements, 'baa');

      assert.equal(laamAlifCount, 4381);
      assert.equal(alifAfter, 55714 - 4381, 'Alif must decrease by exact Laam-Alif count without loss/double-count');
      assert.equal(laamAfter, 38102 - 4381, 'Laam must decrease by exact Laam-Alif count without loss/double-count');
      assert.equal(baaAfter, baaBefore, 'Other letters (e.g. ب) must stay invariant');
      assert.ok(container.textContent.includes('321,373 وحدة في المصحف'), 'Grand total must update to 325,754 - 4,381 = 321,373');

      // Zero extra custom profiles created!
      assert.equal(latestCtx!.customProfiles.length, 0);

      // Close switcher dropdown, then toggle OFF from Level 1 Lab and confirm switcher reflects OFF
      await env.clickElement(labSwitch);
      assert.equal(labSwitch.getAttribute('aria-checked'), 'false');
      assert.equal(latestCtx!.isLaamAlifEnabled, false);
      assert.ok(container.textContent.includes('325,754 وحدة في المصحف'));
      assert.equal(latestCtx!.hasActiveWorkingDraft, false, 'Reverting built-in to default clears temporary working draft cleanly');

      await env.clickElement(switcherBtn);
      const switcherSwitchAfter = env.findElements(
        env.document.body,
        (el) =>
          el.tagName === 'BUTTON' &&
          el.getAttribute('role') === 'switch' &&
          el.getAttribute('aria-label') === 'احتساب اللام ألف (لا) كوحدة إحصائية مستقلة'
      )[0];
      assert.equal(switcherSwitchAfter.getAttribute('aria-checked'), 'false');

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise((r) => setTimeout(r, 10));
      env.restore();
    }
  });

  test('3. Switching standards respects each standard saved Laam-Alif setting, persists via single storage key, and preserves custom/built-in rules without creating duplicates', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;
    const root1 = createRoot(container);

    try {
      await act(async () => {
        root1.render(mountAppTree((c) => { latestCtx = c; }));
      });

      // 1) Enable Laam-Alif on Default standard (workingDraft)
      await act(async () => {
        latestCtx!.toggleLaamAlif(true);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, true);
      assert.equal(latestCtx!.customProfiles.length, 0);

      // 2) Switch to Dotless standard (default ON), then toggle OFF on Dotless
      await act(async () => {
        latestCtx!.setActiveProfileId(DOTLESS_CATEGORIES_PROFILE.id);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, true, 'Dotless starts with Laam-Alif enabled by default');
      await act(async () => {
        latestCtx!.toggleLaamAlif(false);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, false);
      // Verify dotless letter mappings (ب، ت، ث -> baa_dotless) remain completely intact!
      assert.equal(latestCtx!.activeProfile.mappingRules['ب'].targetCategoryId, 'baa_dotless');
      assert.equal(latestCtx!.activeProfile.mappingRules['ت'].targetCategoryId, 'baa_dotless');
      assert.equal(latestCtx!.activeProfile.mappingRules['ث'].targetCategoryId, 'baa_dotless');

      // 3) Create an explicit custom standard from clean Baseline profile and toggle Laam-Alif independently
      let customId = '';
      await act(async () => {
        const res = latestCtx!.createCustomProfile({
          name: 'معيار باحثي الخاص',
          sourceProfile: BASELINE_STANDARD_PROFILE,
          activate: true,
        });
        assert.equal(res.success, true);
        customId = res.profileId!;
      });
      assert.equal(latestCtx!.explicitCustomProfiles.length, 1);
      assert.equal(isLaamAlifRuleEnabled(latestCtx!.activeProfile), false);

      await act(async () => {
        latestCtx!.toggleLaamAlif(true);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, true);
      assert.equal(latestCtx!.activeProfile.id, customId, 'Custom ID must stay immutable');
      assert.equal(latestCtx!.activeProfile.name, 'معيار باحثي الخاص', 'Custom name must stay immutable');
      assert.equal(latestCtx!.customProfiles.length, 1, 'No duplicate custom profile created');

      // Verify GlobalStandardsSwitcher shows custom standard name and "معيار مخصص" type
      const switcherBtn = env.findElements(
        container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'التبديل بين معايير العد الإحصائي'
      )[0];
      await env.clickElement(switcherBtn);
      const menu = env.findElements(env.document.body, (el) => el.getAttribute('role') === 'menu')[0];
      assert.ok(menu.textContent.includes('معيار باحثي الخاص'));
      assert.ok(menu.textContent.includes('معيار مخصص'));

      // 4) Switch across all 3 standards -> each retains its own Laam-Alif state
      await act(async () => {
        latestCtx!.setActiveProfileId(BASELINE_STANDARD_PROFILE.id);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, true, 'Default standard kept its ON setting');

      await act(async () => {
        latestCtx!.setActiveProfileId(DOTLESS_CATEGORIES_PROFILE.id);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, false, 'Dotless kept its OFF setting');

      await act(async () => {
        latestCtx!.setActiveProfileId(customId);
      });
      assert.equal(latestCtx!.isLaamAlifEnabled, true, 'Custom standard kept its ON setting');
      assert.equal(latestCtx!.customProfiles.length, 1);

      // 5) Reload app from single localStorage key and confirm persistence
      const storedRaw = env.localStorage.getItem(STORAGE_KEY_STANDARDS);
      assert.ok(storedRaw, 'Must persist in canonical STORAGE_KEY_STANDARDS');
      await act(async () => {
        root1.unmount();
      });

      const root2 = createRoot(container);
      await act(async () => {
        root2.render(mountAppTree((c) => { latestCtx = c; }));
      });
      assert.equal(latestCtx!.activeProfile.id, customId);
      assert.equal(latestCtx!.isLaamAlifEnabled, true);
      assert.equal(latestCtx!.customProfiles.length, 1);

      // Verify full corpus parity helper matches engine counts
      const corpus = quranCorpusRaw as QuranSurahCorpus[];
      const baseSurahs = surahsFatihahRaw as SurahData[];
      const baseLetterStats = letterStatsFatihahRaw as LetterStatsData;
      const customEffective = getEffectiveSurahsAndStats(
        corpus,
        baseSurahs,
        baseLetterStats,
        latestCtx!.activeProfile,
        'kufi'
      );
      assert.equal(customEffective.letterStats.globalStats['لا'].totalOccurrences, 4381);

      await act(async () => {
        root2.unmount();
      });
    } finally {
      await new Promise((r) => setTimeout(r, 10));
      env.restore();
    }
  });
});
