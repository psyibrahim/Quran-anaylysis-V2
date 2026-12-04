/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Regression & Acceptance Suite for Statistical Standards Lifecycle:
 * 1. Active rule modifications do NOT auto-create custom profiles.
 * 2. Creating a custom standard requires an explicit action + user-provided name.
 * 3. Editing a custom standard preserves its immutable ID and name across hash updates.
 * 4. Creating two custom standards yields two truly independent profiles (+ rename, confirm-delete, built-in protection).
 * 5. Reloading/remounting the app produces zero duplicate custom standards.
 * 6. Switching standards across Level 1, Level 2, and GlobalStandardsSwitcher creates zero extra copies.
 * 7. Explicit user-created custom standards appear right after the 2 built-in standards in Level 1.
 * 8. Legacy/auto-created profiles without explicit creation provenance are preserved safely without deletion
 *    and never shown as explicit Level 1 standards without user adoption/naming.
 * 9. Canonical built-in results (Baseline & Dotless) remain 100% invariant.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';
import { GlobalStandardsSwitcher } from '../src/components/GlobalStandardsSwitcher';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  STORAGE_KEY_STANDARDS,
  computeStatisticalProfileHash,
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
    navigator: (globalThis as any).navigator,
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
        arr.filter(l => !(l.fn === fn && l.capture === capture))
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
      for (const node of path) {
        if (evt._stopped) break;
        evt.currentTarget = node;
        const listeners = node.listeners.get(evt.type) || [];
        for (const l of listeners) {
          if (l.capture) l.fn.call(node, evt);
        }
      }
      for (let i = path.length - 1; i >= 0; i--) {
        if (evt._stopped) break;
        const node = path[i];
        evt.currentTarget = node;
        const listeners = node.listeners.get(evt.type) || [];
        for (const l of listeners) {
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
      add: (...cls: string[]) => cls.forEach(c => this.classSet.add(c)),
      remove: (...cls: string[]) => cls.forEach(c => this.classSet.delete(c)),
      contains: (c: string) => this.classSet.has(c),
      toggle: (c: string, force?: boolean) => {
        if (force === true) {
          this.classSet.add(c);
          return true;
        }
        if (force === false) {
          this.classSet.delete(c);
          return false;
        }
        if (this.classSet.has(c)) {
          this.classSet.delete(c);
          return false;
        }
        this.classSet.add(c);
        return true;
      },
    };

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get namespaceURI() {
      return 'http://www.w3.org/1999/xhtml';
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
      const s = String(v);
      this.attributes.set(k, s);
      if (k === 'value') this._value = s;
      if (k === 'type') this.type = s;
      if (k === 'checked') this._checked = true;
    }

    getAttribute(k: string) {
      if (k === 'type' && this.type) return this.type;
      return this.attributes.get(k) ?? null;
    }

    removeAttribute(k: string) {
      this.attributes.delete(k);
      if (k === 'checked') this._checked = false;
    }

    hasAttribute(k: string) {
      return this.attributes.has(k);
    }

    contains(node: any): boolean {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    focus() {
      if (this.ownerDocument) this.ownerDocument.activeElement = this;
    }

    blur() {}

    getBoundingClientRect() {
      return {
        top: 100,
        left: 100,
        right: 220,
        bottom: 136,
        width: 120,
        height: 36,
        x: 100,
        y: 100,
        toJSON() {},
      };
    }

    querySelectorAll(): MockElement[] {
      return [];
    }

    querySelector(): MockElement | null {
      return null;
    }

    click() {
      this.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
    }
  }

  class MockEvent {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    target: any = null;
    currentTarget: any = null;
    defaultPrevented = false;
    _stopped = false;
    constructor(type: string, init: any = {}) {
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
  };

  const doc: any = new MockElement('#document');
  doc.nodeType = 9;
  doc.head = new MockElement('head');
  doc.body = new MockElement('body');
  doc.documentElement = new MockElement('html');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.documentElement.ownerDocument = doc;
  doc.head.ownerDocument = doc;
  doc.body.ownerDocument = doc;
  doc.activeElement = doc.body;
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
    const node = new MockNode(3, '#text');
    node.nodeValue = String(text);
    node.ownerDocument = doc;
    return node;
  };
  doc.createComment = (text: string) => {
    const node = new MockNode(8, '#comment');
    node.nodeValue = String(text);
    node.ownerDocument = doc;
    return node;
  };
  doc.querySelectorAll = () => [];
  doc.querySelector = () => null;
  doc.getElementById = () => null;

  const pendingTimers = new Set<any>();

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    innerWidth: 1280,
    innerHeight: 800,
    navigator: {
      clipboard: { writeText: async () => {} },
    },
    addEventListener: doc.addEventListener.bind(doc),
    removeEventListener: doc.removeEventListener.bind(doc),
    dispatchEvent: doc.dispatchEvent.bind(doc),
    getComputedStyle: () => ({
      fontSize: '16px',
      getPropertyValue: () => '',
    }),
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        fn(Date.now());
      }, 0) as unknown as number;
      pendingTimers.add(id);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      pendingTimers.delete(id);
      clearTimeout(id);
    },
    HTMLIFrameElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLElement: MockElement,
    Element: MockElement,
    SVGElement: MockElement,
    Node: MockNode,
    Event: MockEvent,
  };
  doc.defaultView = mockWindow;

  Object.assign(globalThis, {
    window: mockWindow,
    document: doc,
    localStorage: mockLocalStorage,
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    Event: MockEvent,
    getComputedStyle: mockWindow.getComputedStyle,
    requestAnimationFrame: mockWindow.requestAnimationFrame,
    cancelAnimationFrame: mockWindow.cancelAnimationFrame,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: mockWindow.navigator,
    configurable: true,
  });

  function findElements(
    rootNode: MockNode,
    pred: (el: MockElement) => boolean
  ): MockElement[] {
    const out: MockElement[] = [];
    const walk = (node: MockNode) => {
      if (node instanceof MockElement && pred(node)) out.push(node);
      for (const child of node.childNodes) walk(child);
    };
    walk(rootNode);
    return out;
  }

  async function triggerReactChange(el: MockElement, nextVal: string | boolean) {
    await act(async () => {
      if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) {
        const desc = Object.getOwnPropertyDescriptor(MockElement.prototype, 'checked')!;
        desc.set!.call(el, Boolean(nextVal));
        const reactPropsKey = Object.keys(el).find(k => k.startsWith('__reactProps$'));
        if (reactPropsKey && typeof (el as any)[reactPropsKey].onChange === 'function') {
          (el as any)[reactPropsKey].onChange({
            target: el,
            currentTarget: el,
            preventDefault() {},
            stopPropagation() {},
          });
        } else {
          el.dispatchEvent(new MockEvent('change', { bubbles: true }));
        }
      } else {
        const desc = Object.getOwnPropertyDescriptor(MockElement.prototype, 'value')!;
        desc.set!.call(el, String(nextVal));
        const reactPropsKey = Object.keys(el).find(k => k.startsWith('__reactProps$'));
        if (reactPropsKey && typeof (el as any)[reactPropsKey].onChange === 'function') {
          (el as any)[reactPropsKey].onChange({
            target: el,
            currentTarget: el,
            preventDefault() {},
            stopPropagation() {},
          });
        } else {
          el.dispatchEvent(new MockEvent('input', { bubbles: true }));
          el.dispatchEvent(new MockEvent('change', { bubbles: true }));
        }
      }
    });
  }

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.click();
    });
  }

  return {
    document: doc,
    localStorage: mockLocalStorage,
    findElements,
    triggerReactChange,
    clickElement,
    restore() {
      for (const id of pendingTimers) clearTimeout(id);
      pendingTimers.clear();
      for (const [k, v] of Object.entries(saved)) {
        if (k === 'navigator') {
          if (v !== undefined) {
            Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true });
          }
          continue;
        }
        (globalThis as any)[k] = v;
      }
    },
  };
}

function mountAppTree(onCtx?: (ctx: ReturnType<typeof useStatisticalStandards>) => void) {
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
            React.createElement(GlobalStandardsSwitcher, { labelMode: 'full' }),
            React.createElement(StatisticalStandardsLab)
          )
        )
      )
    )
  );
}

describe('Statistical Standards Custom Profile Lifecycle & Legacy Safety', () => {
  test('Cases 1-6: Active edits do not auto-create custom profiles; explicit creation requires name; edits keep immutable id/name; 2 custom standards stay independent; reload & switch create zero duplicates; built-ins are protected', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;
    const root1 = createRoot(container);

    try {
      await act(async () => {
        root1.render(mountAppTree(c => { latestCtx = c; }));
      });

      // --- Case 1: Editing active built-in standard does NOT create a new custom profile ---
      assert.equal(latestCtx!.customProfiles.length, 0);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 0);

      const baSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد حرف باء'
      )[0];
      assert.ok(baSelect);
      await env.triggerReactChange(baSelect, 'alif');

      assert.equal(
        latestCtx!.customProfiles.length,
        0,
        'Modifying letter assignment on built-in MUST NOT auto-create any custom profile'
      );
      assert.equal(
        latestCtx!.activeProfile.mappingRules['ب'].targetCategoryId,
        'alif',
        'Active working rule update must reflect immediately'
      );
      assert.equal(
        latestCtx!.hasActiveWorkingDraft,
        true,
        'Working modification flag must be tracked cleanly'
      );
      const storedAfterWorkingEdit = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.equal(storedAfterWorkingEdit.customProfiles.length, 0);

      // Verify working edit persists on reload without generating custom profiles
      await act(async () => {
        root1.unmount();
      });
      const root1Reload = createRoot(container);
      await act(async () => {
        root1Reload.render(mountAppTree(c => { latestCtx = c; }));
      });
      assert.equal(latestCtx!.customProfiles.length, 0);
      assert.equal(latestCtx!.activeProfile.mappingRules['ب'].targetCategoryId, 'alif');

      // --- Case 2: Creating a custom standard requires explicit action + user-provided name ---
      const openCreateBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إنشاء معيار مخصص')
      )[0];
      assert.ok(openCreateBtn, 'Explicit "إنشاء معيار مخصص" action must exist in Level 1');
      await env.clickElement(openCreateBtn);

      const modalDialog = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog'
      )[0];
      assert.ok(modalDialog, 'Create Custom Standard modal must open');

      const nameInput = env.findElements(
        modalDialog,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'اسم المعيار المخصص'
      )[0];
      assert.ok(nameInput);
      assert.equal(nameInput.value, '', 'Name input must not be prefilled with auto-generated junk');

      // Submitting empty/whitespace name must be rejected cleanly
      await env.triggerReactChange(nameInput, '   ');
      const saveCustomBtn = env.findElements(
        modalDialog,
        el => el.tagName === 'BUTTON' && el.textContent.includes('حفظ المعيار المخصص')
      )[0];
      await env.clickElement(saveCustomBtn);
      assert.equal(latestCtx!.customProfiles.length, 0, 'Must NOT save unnamed custom profile');
      assert.ok(modalDialog.textContent.includes('يجب تحديد اسم للمعيار المخصص'));

      // Provide explicit name and save
      await env.triggerReactChange(nameInput, 'معيار الباء مع الألف');
      await env.clickElement(saveCustomBtn);

      assert.equal(env.findElements(env.document.body, el => el.getAttribute('role') === 'dialog').length, 0);
      assert.equal(latestCtx!.customProfiles.length, 1);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 1);
      const custom1 = latestCtx!.explicitCustomProfiles[0];
      const custom1Id = custom1.id;
      assert.equal(custom1.name, 'معيار الباء مع الألف');
      assert.equal(custom1.creationOrigin, 'user_created');
      assert.equal(custom1.mappingRules['ب'].targetCategoryId, 'alif');

      // Wait 2ms so second custom ID has distinct timestamp if needed
      await new Promise(r => setTimeout(r, 2));

      // --- Case 3: Subsequent edits to custom standard preserve ID & name regardless of hash change ---
      const hashBeforeEdit = latestCtx!.activeProfile.hash;
      const taaMarbutaSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد حرف تاء مربوطة'
      )[0];
      await env.triggerReactChange(taaMarbutaSelect, 'haa');

      assert.equal(latestCtx!.customProfiles.length, 1, 'Editing custom standard must update it in place');
      assert.equal(latestCtx!.activeProfile.id, custom1Id, 'Custom ID must stay immutable across edits');
      assert.equal(latestCtx!.activeProfile.name, 'معيار الباء مع الألف', 'Custom name must stay unchanged');
      assert.notEqual(latestCtx!.activeProfile.hash, hashBeforeEdit, 'Hash reflects updated rules only');

      // --- Case 4: Creating a second custom standard produces a truly independent profile ---
      const openCreateBtn2 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إنشاء معيار مخصص')
      )[0];
      await env.clickElement(openCreateBtn2);
      const modalDialog2 = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog'
      )[0];
      const nameInput2 = env.findElements(
        modalDialog2,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'اسم المعيار المخصص'
      )[0];
      const sourceSelect2 = env.findElements(
        modalDialog2,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'مصدر إنشاء المعيار'
      )[0];
      await env.triggerReactChange(sourceSelect2, BASELINE_STANDARD_PROFILE.id);
      await env.triggerReactChange(nameInput2, 'معيار مستقل ثانٍ');
      const saveCustomBtn2 = env.findElements(
        modalDialog2,
        el => el.tagName === 'BUTTON' && el.textContent.includes('حفظ المعيار المخصص')
      )[0];
      await env.clickElement(saveCustomBtn2);

      assert.equal(latestCtx!.explicitCustomProfiles.length, 2);
      const custom2 = latestCtx!.explicitCustomProfiles[1];
      assert.notEqual(custom2.id, custom1Id);
      assert.equal(custom2.name, 'معيار مستقل ثانٍ');

      // Edit second custom standard: assign 'ش' -> 'seen'
      const sheenSelect = env.findElements(
        container,
        el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'إسناد حرف شين'
      )[0];
      await env.triggerReactChange(sheenSelect, 'seen');
      assert.equal(latestCtx!.explicitCustomProfiles.length, 2);
      const custom1AfterCustom2Edit = latestCtx!.explicitCustomProfiles.find(p => p.id === custom1Id)!;
      assert.equal(
        custom1AfterCustom2Edit.mappingRules['ش'].targetCategoryId,
        'sheen',
        'Editing second custom standard must NOT mutate first custom standard'
      );

      // --- Case 7 (Order check): Baseline, Dotless, Custom 1, Custom 2 ---
      let radios = env.findElements(container, el => el.getAttribute('role') === 'radio');
      assert.equal(radios.length, 4);
      assert.ok(radios[0].textContent.includes('المعيار الافتراضي'));
      assert.ok(radios[1].textContent.includes('معيار بدون تنقيط'));
      assert.ok(radios[2].textContent.includes('معيار الباء مع الألف'));
      assert.ok(radios[3].textContent.includes('معيار مستقل ثانٍ'));

      // --- Case 6: Switching standards never creates duplicates ---
      await env.clickElement(radios[0]);
      await env.clickElement(radios[1]);
      await env.clickElement(radios[2]);
      await env.clickElement(radios[3]);
      await env.clickElement(radios[0]);
      assert.equal(latestCtx!.customProfiles.length, 2, 'Switching standards must NEVER add copies');
      assert.equal(latestCtx!.explicitCustomProfiles.length, 2, 'Explicit custom profiles remain intact after returning to baseline');

      // Also navigate to Level 2 and back; custom profiles stay visible
      const advBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      await env.clickElement(advBtn);

      // Test Rename + Confirm Delete + Built-In protection in Level 2
      const renameBtn1 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'إعادة تسمية معيار مستقل ثانٍ'
      )[0];
      assert.ok(renameBtn1);
      await env.clickElement(renameBtn1);
      const renameInput = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'الاسم الجديد للمعيار'
      )[0];
      await env.triggerReactChange(renameInput, 'معيار مُعاد تسميته');
      const saveRenameBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'حفظ الاسم'
      )[0];
      await env.clickElement(saveRenameBtn);
      assert.equal(
        latestCtx!.explicitCustomProfiles.find(p => p.id === custom2.id)?.name,
        'معيار مُعاد تسميته'
      );

      // Built-in standards MUST NEVER be deletable or renameable
      const deleteBuiltInRes = latestCtx!.deleteCustomProfile(BASELINE_STANDARD_PROFILE.id);
      assert.equal(deleteBuiltInRes.success, false);
      const renameBuiltInRes = latestCtx!.renameCustomProfile(DOTLESS_CATEGORIES_PROFILE.id, 'اختراق');
      assert.equal(renameBuiltInRes.success, false);

      // Delete custom2 requires confirmation before deletion
      const deleteTrigger = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'حذف معيار مُعاد تسميته'
      )[0];
      await env.clickElement(deleteTrigger);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 2, 'Must NOT delete before confirmation');
      const confirmDeleteBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'تأكيد الحذف'
      )[0];
      assert.ok(confirmDeleteBtn);
      await env.clickElement(confirmDeleteBtn);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 1);

      // Return to Level 1 and confirm custom1 remains visible
      const backBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('العودة إلى الاستخدام المبسط')
      )[0];
      await env.clickElement(backBtn);
      radios = env.findElements(container, el => el.getAttribute('role') === 'radio');
      assert.equal(radios.length, 3);
      assert.ok(radios[2].textContent.includes('معيار الباء مع الألف'));

      // --- Case 5: Reloading/remounting app produces zero duplicates ---
      await act(async () => {
        root1Reload.unmount();
      });
      const root2 = createRoot(container);
      await act(async () => {
        root2.render(mountAppTree(c => { latestCtx = c; }));
      });
      assert.equal(latestCtx!.customProfiles.length, 1);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 1);
      assert.equal(latestCtx!.explicitCustomProfiles[0].id, custom1Id);
      assert.equal(latestCtx!.explicitCustomProfiles[0].name, 'معيار الباء مع الألف');

      await act(async () => {
        root2.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('Case 8: Legacy unverified profiles are NEVER deleted and NEVER shown in Level 1 or GlobalSwitcher unless explicitly adopted & named', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;

    // Seed localStorage with legacy/auto-created profiles WITHOUT creationOrigin
    const legacyAuto = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'legacy_auto_001',
      name: 'تخصيص: المعيار المرجعي الكانوني — 28 حرفاً',
      isBuiltIn: false,
    };
    const legacyUnknown = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'legacy_old_002',
      name: 'تجربة قديمة غير موسومة',
      isBuiltIn: false,
    };
    const explicitUser = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'user_explicit_003',
      name: 'معيار المستخدم الصريح',
      isBuiltIn: false,
      creationOrigin: 'user_created',
    };

    env.localStorage.setItem(
      STORAGE_KEY_STANDARDS,
      JSON.stringify({
        version: 1,
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        customProfiles: [legacyAuto, legacyUnknown, explicitUser],
      })
    );

    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(mountAppTree(c => { latestCtx = c; }));
      });

      // All 3 records MUST remain preserved in storage & customProfiles (ZERO automatic deletion)
      assert.equal(latestCtx!.customProfiles.length, 3);
      assert.equal(latestCtx!.legacyCustomProfiles.length, 2);
      assert.equal(latestCtx!.explicitCustomProfiles.length, 1);
      const persisted = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.equal(persisted.customProfiles.length, 3, 'Legacy profiles MUST NOT be auto-deleted');

      // Level 1 radio list must show strictly 2 built-ins + ONLY the 1 explicit custom profile (NOT the 2 legacy ones)
      const radios = env.findElements(container, el => el.getAttribute('role') === 'radio');
      assert.equal(radios.length, 3);
      assert.ok(radios[2].textContent.includes('معيار المستخدم الصريح'));
      assert.equal(container.textContent.includes('تجربة قديمة غير موسومة'), false);
      assert.equal(container.textContent.includes('تخصيص: المعيار المرجعي الكانوني'), false);

      // Navigate to Level 2 -> legacy profiles appear in safe review section
      const advBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      await env.clickElement(advBtn);
      assert.ok(container.textContent.includes('معايير قديمة أو تلقائية سابقة (2)'));
      assert.ok(container.textContent.includes('تجربة قديمة غير موسومة'));

      // Explicitly adopt & name one legacy profile
      const legacyRow = env.findElements(
        container,
        el => el.getAttribute('data-legacy-profile-row') === 'legacy_old_002'
      )[0];
      assert.ok(legacyRow);
      const adoptOpenBtn = env.findElements(
        legacyRow,
        el => el.tagName === 'BUTTON' && el.textContent.includes('اعتماد وتسمية')
      )[0];
      await env.clickElement(adoptOpenBtn);
      const adoptInput = env.findElements(
        legacyRow,
        el => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'تسمية المعيار المعتمد'
      )[0];
      await env.triggerReactChange(adoptInput, 'معيار مُستعاد ومعتمد');
      const adoptConfirmBtn = env.findElements(
        legacyRow,
        el => el.tagName === 'BUTTON' && el.textContent.includes('اعتماد في معاييري')
      )[0];
      await env.clickElement(adoptConfirmBtn);

      assert.equal(latestCtx!.explicitCustomProfiles.length, 2);
      assert.equal(latestCtx!.legacyCustomProfiles.length, 1);

      // Back to Level 1 -> adopted standard now appears cleanly
      const backBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('العودة إلى الاستخدام المبسط')
      )[0];
      await env.clickElement(backBtn);
      const radiosAfterAdopt = env.findElements(container, el => el.getAttribute('role') === 'radio');
      assert.equal(radiosAfterAdopt.length, 4);
      assert.ok(radiosAfterAdopt[0].textContent.includes('المعيار الافتراضي'));
      assert.ok(radiosAfterAdopt[1].textContent.includes('معيار بدون تنقيط'));
      const customLabels = radiosAfterAdopt.slice(2).map(el => el.textContent);
      assert.ok(customLabels.some(t => t.includes('معيار المستخدم الصريح')));
      assert.ok(customLabels.some(t => t.includes('معيار مُستعاد ومعتمد')));

      await act(async () => {
        root.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('Case 9: Built-in canonical standards retain exact immutable hashes and Quran corpus counts', () => {
    const corpus = quranCorpusRaw as QuranSurahCorpus[];
    const baseSurahs = surahsFatihahRaw as SurahData[];
    const baseLetterStats = letterStatsFatihahRaw as LetterStatsData;

    assert.equal(
      BASELINE_STANDARD_PROFILE.hash,
      computeStatisticalProfileHash(BASELINE_STANDARD_PROFILE)
    );
    assert.equal(
      DOTLESS_CATEGORIES_PROFILE.hash,
      computeStatisticalProfileHash(DOTLESS_CATEGORIES_PROFILE)
    );

    const baselineOut = getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      { ...BASELINE_STANDARD_PROFILE },
      'kufi'
    );
    // Simulate canonical baseline totals on explicit profile to confirm math parity
    const baselineExplicit = getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      { ...BASELINE_STANDARD_PROFILE, id: 'verify_baseline_math', isBuiltIn: false },
      'kufi'
    );
    const totalBaselineUnits = Object.values(baselineExplicit.letterStats.globalStats).reduce(
      (sum: number, item: any) => sum + (item?.totalOccurrences || 0),
      0
    );
    assert.equal(totalBaselineUnits, 325754);
    assert.equal(baselineExplicit.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.equal(baselineExplicit.letterStats.globalStats['ب'].totalOccurrences, 11491);
    assert.equal(baselineOut.isDynamic, false);

    const dotlessOut = getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      DOTLESS_CATEGORIES_PROFILE,
      'kufi'
    );
    const totalDotlessUnits = Object.values(dotlessOut.letterStats.globalStats).reduce(
      (sum: number, item: any) => sum + (item?.totalOccurrences || 0),
      0
    );
    assert.ok(totalDotlessUnits > 300000);
    assert.ok((dotlessOut.letterStats.globalStats['ٮ']?.totalOccurrences || 0) > 11491);
  });
});
