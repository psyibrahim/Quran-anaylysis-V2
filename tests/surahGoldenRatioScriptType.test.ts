import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { SurahGoldenRatioSection } from '../src/components/SurahGoldenRatioSection';
import { calculateSurahGoldenRatio } from '../src/utils/goldenRatio';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import corpusData from '../src/data/quranCorpus.json';
import surahsData from '../src/data/surahs.json';
import type { QuranSurahCorpus, SurahData } from '../src/types';

function installMinimalDom() {
  const keys = [
    'window', 'document', 'HTMLElement', 'HTMLIFrameElement', 'HTMLInputElement',
    'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLButtonElement', 'SVGElement',
    'Element', 'Node', 'NodeFilter', 'getComputedStyle', 'localStorage',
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
    type = '';
    className = '';
    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }
    setAttribute(name: string, val: string) {
      this.attributes.set(name, String(val));
      if (name === 'class') this.className = String(val);
      if (name === 'type') this.type = String(val);
    }
    getAttribute(name: string) { return this.attributes.get(name) ?? null; }
    removeAttribute(name: string) { this.attributes.delete(name); }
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
    focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  }

  class MockHTMLIFrameElement extends MockElement {}
  class MockHTMLInputElement extends MockElement {}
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
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ direction: 'rtl', display: '', getPropertyValue: () => '' }),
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

function findButtonByText(root: any, label: string): any {
  let found: any = null;
  const walk = (n: any) => {
    if (found || !n) return;
    if (n.nodeType === 1 && n.tagName === 'BUTTON' && n.textContent.trim() === label) {
      found = n;
      return;
    }
    for (const ch of n.childNodes || []) walk(ch);
  };
  walk(root);
  return found;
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

test('SurahGoldenRatioSection updates activeVerseDetail.charCount live across uthmani and simple script toggles without remounting', async () => {
  const surahs = surahsData as unknown as SurahData[];
  const corpus = corpusData as unknown as QuranSurahCorpus[];
  const fatihah = surahs[0];
  const goldenMetrics = calculateSurahGoldenRatio(fatihah, corpus[0].ayahs, BASELINE_STANDARD_PROFILE);

  const env = installMinimalDom();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        React.createElement(
          StatisticalStandardsProvider,
          null,
          React.createElement(SurahGoldenRatioSection, {
            surah: fatihah,
            goldenMetrics,
            isLight: true,
            activeProfile: BASELINE_STANDARD_PROFILE,
          })
        )
      );
    });

    // Preserve root element instance across toggles to prove state updates happen without remounting
    const mountedSectionNode = container.firstChild;
    assert.ok(mountedSectionNode, 'Mounted SurahGoldenRatioSection root node must exist');

    const uthmaniBtn = () => findButtonByText(container, 'عثماني');
    const simpleBtn = () => findButtonByText(container, 'إملائي');
    const click = async (btn: any) => {
      assert.ok(btn, 'Target button must exist');
      await act(async () => {
        btn.dispatchEvent({ type: 'click', bubbles: true });
      });
    };

    // 1. Default focalLevel = 'word' -> Al-Fatihah Ayah 6 (Uthmani = 18, Simple = 19, words = 3)
    assert.ok(container.textContent.includes('الآية رقم #6'));
    assert.ok(container.textContent.includes('3 كلمة'));
    assert.ok(container.textContent.includes('18 وحدة إحصائية'));

    await click(simpleBtn());
    assert.equal(container.firstChild, mountedSectionNode, 'Switching script must not remount component');
    assert.ok(container.textContent.includes('الآية رقم #6'));
    assert.ok(container.textContent.includes('3 كلمة'));
    assert.ok(container.textContent.includes('19 وحدة إحصائية'));

    await click(uthmaniBtn());
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('18 وحدة إحصائية'));

    // 2. focalLevel = 'char' -> Al-Fatihah Ayah 6 (Uthmani = 18, Simple = 19)
    await click(findButtonIncludingText(container, 'وحدة القطع الإحصائية'));
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('الآية رقم #6'));
    assert.ok(container.textContent.includes('18 وحدة إحصائية'));

    await click(simpleBtn());
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('19 وحدة إحصائية'));

    await click(uthmaniBtn());
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('18 وحدة إحصائية'));

    // 3. focalLevel = 'ayah' -> Al-Fatihah Ayah 4 (Uthmani = 11, Simple = 12, words = 3)
    await click(findButtonIncludingText(container, 'آية القطع الذهبي'));
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('الآية رقم #4'));
    assert.ok(container.textContent.includes('3 كلمة'));
    assert.ok(container.textContent.includes('11 وحدة إحصائية'));

    await click(simpleBtn());
    assert.equal(container.firstChild, mountedSectionNode, 'Switching to simple in ayah mode must preserve mounted state & focalLevel');
    assert.ok(container.textContent.includes('الآية رقم #4'));
    assert.ok(container.textContent.includes('3 كلمة'));
    assert.ok(container.textContent.includes('12 وحدة إحصائية'));

    await click(uthmaniBtn());
    assert.equal(container.firstChild, mountedSectionNode);
    assert.ok(container.textContent.includes('11 وحدة إحصائية'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});
