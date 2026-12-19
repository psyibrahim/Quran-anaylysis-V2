/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Verification Suite:
 * Independent Dotless & Standards-Aware Search inside Statistical Standards Lab
 * vs Completely Untouched Central Search
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import hafsCorpusRaw from '../src/data/quranCorpus.json' with { type: 'json' };
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json' with { type: 'json' };
import type { QuranSurahCorpus } from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
} from '../src/utils/statisticalStandardsEngine';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';
import {
  normalizeTextForStatisticalStandard,
  findStandardsMatchesInText,
  isStandardsTextMatch,
  searchCorpusWithStandard,
} from '../src/utils/standardsSearchEngine';
import { getSharedSearchEngine, resetGlobalDotlessSearchConfig } from '../src/search/searchEngine';
import { buildHighlightSegments } from '../src/search/highlightSpans';
import {
  saveQuranDisplayPreferences,
  transformQuranTextForDisplay,
  QURAN_DISPLAY_STORAGE_KEYS,
} from '../src/utils/dotlessDisplay';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { StandardsQuranSearchPanel } from '../src/components/standards/StandardsQuranSearchPanel';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';

const hafsCorpus = hafsCorpusRaw as unknown as QuranSurahCorpus[];
const warshCorpus = warshCorpusRaw as unknown as QuranSurahCorpus[];

// Minimal interactive DOM shim for mounting StatisticalStandardsLab in node:test
function installDomShim() {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevResizeObserver = (globalThis as any).ResizeObserver;
  const prevMutationObserver = (globalThis as any).MutationObserver;
  const prevMatchMedia = (globalThis as any).matchMedia;
  const prevActEnv = (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  const prevGetComputedStyle = (globalThis as any).getComputedStyle;
  const prevRAF = (globalThis as any).requestAnimationFrame;
  const prevCAF = (globalThis as any).cancelAnimationFrame;
  const prevNode = (globalThis as any).Node;
  const prevNodeFilter = (globalThis as any).NodeFilter;

  const storageMap = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
    clear: () => storageMap.clear(),
    key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  class FakeNode {
    static ELEMENT_NODE = 1;
    static TEXT_NODE = 3;
    static COMMENT_NODE = 8;
    static DOCUMENT_NODE = 9;
    nodeType: number;
    parentNode: any = null;
    childNodes: any[] = [];
    ownerDocument: any;
    constructor(nodeType: number, ownerDocument: any) {
      this.nodeType = nodeType;
      this.ownerDocument = ownerDocument;
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get firstChild() {
      return this.childNodes[0] ?? null;
    }
    get lastChild() {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
    }
    get previousSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? this.parentNode.childNodes[idx - 1] ?? null : null;
    }
    appendChild(child: any) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(child: any, ref: any) {
      if (!ref) return this.appendChild(child);
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.childNodes.indexOf(ref);
      child.parentNode = this;
      if (idx === -1) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
      return child;
    }
    removeChild(child: any) {
      const idx = this.childNodes.indexOf(child);
      if (idx !== -1) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    get textContent(): string {
      return this.childNodes.map((c: any) => c.textContent ?? '').join('');
    }
    set textContent(v: string) {
      this.childNodes = [];
      if (v) {
        const tn = new FakeTextNode(String(v), this.ownerDocument);
        this.appendChild(tn);
      }
    }
    addEventListener() {}
    removeEventListener() {}
    dispatchEvent() {
      return true;
    }
    contains(other: any): boolean {
      if (other === this) return true;
      return this.childNodes.some((c: any) => (c.contains ? c.contains(other) : c === other));
    }
  }

  class FakeTextNode extends FakeNode {
    data: string;
    constructor(data: string, ownerDocument: any) {
      super(3, ownerDocument);
      this.data = data;
    }
    override get textContent() {
      return this.data;
    }
    override set textContent(v: string) {
      this.data = String(v);
    }
    get nodeValue() {
      return this.data;
    }
    set nodeValue(v: string) {
      this.data = String(v);
    }
    get length() {
      return this.data.length;
    }
  }

  class FakeCommentNode extends FakeNode {
    data: string;
    constructor(data: string, ownerDocument: any) {
      super(8, ownerDocument);
      this.data = data;
    }
    override get textContent() {
      return '';
    }
  }

  class FakeElement extends FakeNode {
    tagName: string;
    nodeName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {
      setProperty(k: string, v: string) {
        this[k] = v;
      },
      removeProperty(k: string) {
        delete this[k];
      },
      getPropertyValue(k: string) {
        return this[k] ?? '';
      },
    };
    value = '';
    checked = false;
    selected = false;
    defaultSelected = false;
    disabled = false;
    get options() {
      const opts: FakeElement[] = [];
      const collect = (n: any) => {
        if (!n) return;
        if (n.nodeType === 1 && n.tagName === 'OPTION') opts.push(n);
        if (n.childNodes) n.childNodes.forEach(collect);
      };
      collect(this);
      return opts;
    }
    classList = {
      add: () => {},
      remove: () => {},
      toggle: () => false,
      contains: () => false,
    };
    constructor(tag: string, ownerDocument: any) {
      super(1, ownerDocument);
      this.tagName = tag.toUpperCase();
      this.nodeName = this.tagName;
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === 'value') this.value = String(v);
    }
    getAttribute(k: string) {
      return this.attributes.has(k) ? this.attributes.get(k)! : null;
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    hasAttribute(k: string) {
      return this.attributes.has(k);
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 };
    }
    getClientRects() {
      return [];
    }
    focus() {}
    blur() {}
  }

  const document: any = {
    nodeType: 9,
    documentElement: null,
    body: null,
    head: null,
    activeElement: null,
    createElement: (tag: string) => new FakeElement(tag, document),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag, document),
    createTextNode: (t: string) => new FakeTextNode(t, document),
    createComment: (t: string) => new FakeCommentNode(t, document),
    createRange: () => ({
      setStart: () => {},
      setEnd: () => {},
      getClientRects: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    }),
    createTreeWalker: (root: any) => {
      const nodes: any[] = [];
      const walk = (n: any) => {
        if (!n) return;
        if (n.nodeType === 3) nodes.push(n);
        if (n.childNodes) n.childNodes.forEach(walk);
      };
      walk(root);
      let idx = -1;
      return {
        nextNode: () => {
          idx += 1;
          return idx < nodes.length ? nodes[idx] : null;
        },
      };
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  document.documentElement = new FakeElement('html', document);
  document.head = new FakeElement('head', document);
  document.body = new FakeElement('body', document);
  document.documentElement.appendChild(document.head);
  document.documentElement.appendChild(document.body);

  const windowObj: any = {
    document,
    localStorage,
    navigator: { userAgent: 'node-test' },
    location: { href: 'http://localhost:3000/' },
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    getComputedStyle: () => ({ display: 'block', getPropertyValue: () => '' }),
    matchMedia: () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
    cancelAnimationFrame: (id: any) => clearTimeout(id),
    HTMLInputElement: FakeElement,
    HTMLTextAreaElement: FakeElement,
    HTMLSelectElement: FakeElement,
    HTMLIFrameElement: class FakeIFrameElement extends FakeElement {},
    HTMLElement: FakeElement,
    Element: FakeElement,
    Node: FakeNode,
    Event: class FakeEvent {
      type: string;
      bubbles: boolean;
      constructor(type: string, opts?: any) {
        this.type = type;
        this.bubbles = Boolean(opts?.bubbles);
      }
    },
    MouseEvent: class FakeMouseEvent {
      type: string;
      bubbles: boolean;
      constructor(type: string, opts?: any) {
        this.type = type;
        this.bubbles = Boolean(opts?.bubbles);
      }
    },
    KeyboardEvent: class FakeKeyboardEvent {
      type: string;
      key: string;
      constructor(type: string, opts?: any) {
        this.type = type;
        this.key = opts?.key ?? '';
      }
    },
  };

  document.defaultView = windowObj;
  (globalThis as any).window = windowObj;
  (globalThis as any).document = document;
  (globalThis as any).localStorage = localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    value: windowObj.navigator,
    configurable: true,
    writable: true,
  });
  (globalThis as any).getComputedStyle = windowObj.getComputedStyle;
  (globalThis as any).matchMedia = windowObj.matchMedia;
  (globalThis as any).requestAnimationFrame = windowObj.requestAnimationFrame;
  (globalThis as any).cancelAnimationFrame = windowObj.cancelAnimationFrame;
  (globalThis as any).Node = FakeNode;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).MutationObserver = class {
    observe() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const findElements = (root: any, pred: (el: any) => boolean): any[] => {
    const out: any[] = [];
    const walk = (n: any) => {
      if (!n) return;
      if (n.nodeType === 1 && pred(n)) out.push(n);
      if (n.childNodes) n.childNodes.forEach(walk);
    };
    walk(root);
    return out;
  };

  const getReactProps = (el: any) => {
    const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
    return key ? el[key] : null;
  };

  const clickElement = async (el: any) => {
    const props = getReactProps(el);
    assert.ok(props && typeof props.onClick === 'function', `No onClick handler on ${el.tagName}`);
    await act(async () => {
      props.onClick({
        preventDefault: () => {},
        stopPropagation: () => {},
        currentTarget: el,
        target: el,
      });
    });
  };

  const changeInput = async (el: any, value: string) => {
    el.value = value;
    const props = getReactProps(el);
    assert.ok(props && typeof props.onChange === 'function', `No onChange handler on ${el.tagName}`);
    await act(async () => {
      props.onChange({
        target: el,
        currentTarget: el,
        preventDefault: () => {},
        stopPropagation: () => {},
      });
    });
  };

  return {
    document,
    localStorage,
    findElements,
    clickElement,
    changeInput,
    restore() {
      (globalThis as any).window = prevWindow;
      (globalThis as any).document = prevDocument;
      if (prevNavigatorDescriptor) {
        Object.defineProperty(globalThis, 'navigator', prevNavigatorDescriptor);
      }
      (globalThis as any).localStorage = prevLocalStorage;
      (globalThis as any).ResizeObserver = prevResizeObserver;
      (globalThis as any).MutationObserver = prevMutationObserver;
      (globalThis as any).matchMedia = prevMatchMedia;
      (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
      (globalThis as any).getComputedStyle = prevGetComputedStyle;
      (globalThis as any).requestAnimationFrame = prevRAF;
      (globalThis as any).cancelAnimationFrame = prevCAF;
      (globalThis as any).Node = prevNode;
      (globalThis as any).NodeFilter = prevNodeFilter;
    },
  };
}

test('1. Dotted ↔ dotless equivalence under DOTLESS_CATEGORIES_PROFILE (and strict distinction under BASELINE)', () => {
  const hafs1_1 = hafsCorpus[0].ayahs[0].textUthmani; // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  const hafs1_2 = hafsCorpus[0].ayahs[1].textUthmani; // ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
  const hafs112_1 = hafsCorpus[111].ayahs[0].textUthmani; // قُلْ هُوَ ٱللَّهُ أَحَدٌ

  // Dotted text searched with dotless queries
  for (const q of ['ٮسم', 'تسم', 'ثسم', 'بسم']) {
    const matches = findStandardsMatchesInText(hafs1_1, q, DOTLESS_CATEGORIES_PROFILE);
    assert.equal(matches.length, 1, `Dotless query "${q}" must match بِسْمِ`);
    assert.equal(matches[0].matchedSlice, 'بِسْمِ');
  }

  for (const q of ['رٮ', 'رت', 'رث', 'زٮ', 'زت', 'زث', 'رب']) {
    const matches = findStandardsMatchesInText(hafs1_2, q, DOTLESS_CATEGORIES_PROFILE);
    assert.equal(matches.length, 1, `Dotless query "${q}" must match رَبِّ`);
    assert.equal(matches[0].matchedSlice, 'رَبِّ');
  }

  for (const q of ['ڡل', 'فل', 'قل']) {
    const matches = findStandardsMatchesInText(hafs112_1, q, DOTLESS_CATEGORIES_PROFILE);
    assert.equal(matches.length, 1, `Dotless query "${q}" must match قُلْ`);
    assert.equal(matches[0].matchedSlice, 'قُلْ');
  }

  // ج / ح / خ equivalence under dotless
  for (const q of ['الحمد', 'الجمد', 'الخمد']) {
    const matches = findStandardsMatchesInText(hafs1_2, q, DOTLESS_CATEGORIES_PROFILE);
    assert.equal(matches.length, 1, `Dotless query "${q}" must match ٱلْحَمْدُ`);
    assert.equal(matches[0].matchedSlice, 'ٱلْحَمْدُ');
  }

  // Reverse: dotless text searched with dotted query
  assert.equal(
    isStandardsTextMatch('ٮسم الله الرحمن الرحىم', 'ثسم', DOTLESS_CATEGORIES_PROFILE),
    true
  );
  assert.equal(
    isStandardsTextMatch('ڡل هو الله احد', 'قل', DOTLESS_CATEGORIES_PROFILE),
    true
  );
  assert.equal(
    isStandardsTextMatch('رٮ العلمىن', 'زث', DOTLESS_CATEGORIES_PROFILE),
    true
  );

  // Noon exception MUST be preserved per DOTLESS_CATEGORIES_PROFILE
  assert.equal(
    isStandardsTextMatch('رَنّ', 'رب', DOTLESS_CATEGORIES_PROFILE),
    false,
    'ن stays independent in DOTLESS_CATEGORIES_PROFILE and must NOT match ب/ت/ث'
  );
  assert.equal(
    isStandardsTextMatch('رَبِّ', 'رن', DOTLESS_CATEGORIES_PROFILE),
    false,
    'ن must NOT match رَبِّ under DOTLESS_CATEGORIES_PROFILE'
  );

  // Under BASELINE_STANDARD_PROFILE, dotted letters remain strictly distinct
  for (const q of ['ٮسم', 'تسم', 'ثسم']) {
    assert.equal(
      findStandardsMatchesInText(hafs1_1, q, BASELINE_STANDARD_PROFILE).length,
      0,
      `BASELINE must NOT match "${q}" against بِسْمِ`
    );
  }
  for (const q of ['رٮ', 'رت', 'رث', 'زٮ', 'زت']) {
    assert.equal(
      findStandardsMatchesInText(hafs1_2, q, BASELINE_STANDARD_PROFILE).length,
      0,
      `BASELINE must NOT match "${q}" against رَبِّ`
    );
  }
  for (const q of ['ڡل', 'فل']) {
    assert.equal(
      findStandardsMatchesInText(hafs112_1, q, BASELINE_STANDARD_PROFILE).length,
      0,
      `BASELINE must NOT match "${q}" against قُلْ`
    );
  }
  for (const q of ['الجمد', 'الخمد']) {
    assert.equal(
      findStandardsMatchesInText(hafs1_2, q, BASELINE_STANDARD_PROFILE).length,
      0,
      `BASELINE must NOT match "${q}" against ٱلْحَمْدُ`
    );
  }
});

test('2. Switching across all built-in and custom standards changes search results strictly according to each standard', () => {
  // Taa Marbuta handling across standards:
  // BASELINE: ة -> ت, DOTLESS: ة -> ه, INDEPENDENT_SPECIAL: ة -> ة
  const sample = 'رَحْمَةُ رَبِّكَ';
  assert.equal(isStandardsTextMatch(sample, 'رحمت', BASELINE_STANDARD_PROFILE), true);
  assert.equal(isStandardsTextMatch(sample, 'رحمه', BASELINE_STANDARD_PROFILE), false);
  assert.equal(isStandardsTextMatch(sample, 'رحمه', DOTLESS_CATEGORIES_PROFILE), true);
  // ة -> ه and ت -> ٮ in DOTLESS, so 'رحمت' normalizes to 'رحمٮ' != 'رحمه'
  assert.equal(isStandardsTextMatch('رَحْمَةُ', 'رحمت', DOTLESS_CATEGORIES_PROFILE), false);
  assert.equal(isStandardsTextMatch('رَحْمَةُ', 'رحمه', DOTLESS_CATEGORIES_PROFILE), true);
  assert.equal(isStandardsTextMatch(sample, 'رحمت', INDEPENDENT_SPECIAL_CATEGORIES_PROFILE), false);
  assert.equal(isStandardsTextMatch(sample, 'رحمه', INDEPENDENT_SPECIAL_CATEGORIES_PROFILE), false);
  assert.equal(isStandardsTextMatch(sample, 'رحمة', INDEPENDENT_SPECIAL_CATEGORIES_PROFILE), true);

  // Hamza separation: BASELINE maps ء -> ا, INDEPENDENT_HAMZA keeps ء separate
  const hamzaResBase = searchCorpusWithStandard(hafsCorpus, 'سماء', BASELINE_STANDARD_PROFILE);
  const hamzaResIndep = searchCorpusWithStandard(hafsCorpus, 'سماء', INDEPENDENT_HAMZA_PROFILE);
  assert.ok(hamzaResBase.totalMatches > 0);
  assert.ok(hamzaResIndep.totalMatches > 0);
  assert.equal(
    isStandardsTextMatch('شَيْءٌ', 'شيا', BASELINE_STANDARD_PROFILE),
    true,
    'BASELINE merges ء into ا'
  );
  assert.equal(
    isStandardsTextMatch('شَيْءٌ', 'شيا', INDEPENDENT_HAMZA_PROFILE),
    false,
    'INDEPENDENT_HAMZA keeps ء distinct from ا'
  );

  // Dagger Alif in ADVANCED_PHONETIC_PROFILE (\u0670 -> ا) vs BASELINE (\u0670 excluded)
  assert.equal(
    isStandardsTextMatch('مَٰلِكِ', 'مالك', ADVANCED_PHONETIC_PROFILE),
    true,
    'ADVANCED_PHONETIC counts dagger alif as ا'
  );
  assert.equal(
    isStandardsTextMatch('مَٰلِكِ', 'مالك', BASELINE_STANDARD_PROFILE),
    false,
    'BASELINE excludes dagger alif'
  );
  assert.equal(
    isStandardsTextMatch('مَٰلِكِ', 'ملك', BASELINE_STANDARD_PROFILE),
    true,
    'BASELINE matches مَٰلِكِ with ملك'
  );

  // Corpus-wide dotless search produces strictly more matches than baseline for merged letters
  // 'قبل' matches 118 words under BASELINE, and 131 under DOTLESS (surfacing قُتِلَ / قَٰتَلَ / قَتَلَ / قَتْلَ)
  const qResBase = searchCorpusWithStandard(hafsCorpus, 'قبل', BASELINE_STANDARD_PROFILE, {
    boundaryMode: 'whole_word',
  });
  const qResDotless = searchCorpusWithStandard(hafsCorpus, 'قبل', DOTLESS_CATEGORIES_PROFILE, {
    boundaryMode: 'whole_word',
  });
  assert.ok(
    qResDotless.totalMatches > qResBase.totalMatches,
    `Dotless whole-word 'قبل' (${qResDotless.totalMatches}) must exceed baseline (${qResBase.totalMatches})`
  );
  // Confirm non-trivial dotless-only matches appear (e.g. قُتِلَ / قَٰتَلَ / قَتَلَ)
  const dotlessSlices = new Set(qResDotless.matches.map((m) => m.matchedSlice));
  const baselineSlices = new Set(qResBase.matches.map((m) => m.matchedSlice));
  const extraSlices = Array.from(dotlessSlices).filter((s) => !baselineSlices.has(s));
  assert.ok(extraSlices.length > 0, 'Dotless search must surface words matching after dot removal');

  // Custom profile (e.g. merging ONLY ق -> ف without touching ب/ت/ث)
  const customBase = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'custom_merge_qaaf_faa',
    name: 'معيار مخصص دمج القاف والفاء',
    isBuiltIn: false,
    mappingRules: {
      ...BASELINE_STANDARD_PROFILE.mappingRules,
      ق: {
        sourceGrapheme: 'ق',
        sourceName: 'قاف',
        action: 'map_single' as const,
        targetCategoryId: 'faa',
        description: 'دمج القاف في الفاء',
      },
    },
  };
  const customProfile: StatisticalStandardProfile = {
    ...customBase,
    hash: computeStatisticalProfileHash(customBase),
  };

  assert.equal(isStandardsTextMatch('قُلْ', 'فل', customProfile), true);
  assert.equal(isStandardsTextMatch('رَبِّ', 'رت', customProfile), false);
});

test('3. Architectural Alignment: Central Search supports explicit dotless queries while keeping dotted queries independent of Reader display and standards', () => {
  // Static guard: Central Search must still never depend on reader display preferences storage keys
  const searchFiles = fs
    .readdirSync(path.resolve('src/search'))
    .filter((f) => f.endsWith('.ts'));
  for (const file of searchFiles) {
    const content = fs.readFileSync(path.resolve('src/search', file), 'utf8');
    assert.equal(
      /QURAN_DISPLAY_STORAGE_KEYS|loadQuranDisplayPreferences|saveQuranDisplayPreferences/i.test(
        content
      ),
      false,
      `Central search file src/search/${file} must not couple to reader localStorage display preferences`
    );
  }

  // Runtime independence from reader display preferences in localStorage
  const env = installDomShim();
  try {
    const centralEngine = getSharedSearchEngine();

    // Baseline preferences: dotless OFF
    saveQuranDisplayPreferences(
      { dotlessEnabled: false, stripTashkeel: false },
      env.localStorage
    );
    const centralBefore = centralEngine.search('رب', {
      mode: 'orthographic',
      reading: 'hafs',
    });
    const centralDotlessQueryBefore = centralEngine.search('رت', {
      mode: 'orthographic',
      reading: 'hafs',
    });
    const stdBeforeDotless = searchCorpusWithStandard(
      hafsCorpus,
      'رب',
      DOTLESS_CATEGORIES_PROFILE,
      { boundaryMode: 'whole_word' }
    );
    const stdBeforeBase = searchCorpusWithStandard(
      hafsCorpus,
      'رب',
      BASELINE_STANDARD_PROFILE,
      { boundaryMode: 'whole_word' }
    );

    // Flip reader display mode to dotless ON + strip tashkeel
    saveQuranDisplayPreferences(
      { dotlessEnabled: true, stripTashkeel: true },
      env.localStorage
    );
    assert.equal(env.localStorage.getItem(QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled), 'true');

    const centralAfter = centralEngine.search('رب', {
      mode: 'orthographic',
      reading: 'hafs',
    });
    const centralDotlessQueryAfter = centralEngine.search('رت', {
      mode: 'orthographic',
      reading: 'hafs',
    });
    const stdAfterDotless = searchCorpusWithStandard(
      hafsCorpus,
      'رب',
      DOTLESS_CATEGORIES_PROFILE,
      { boundaryMode: 'whole_word' }
    );
    const stdAfterBase = searchCorpusWithStandard(
      hafsCorpus,
      'رب',
      BASELINE_STANDARD_PROFILE,
      { boundaryMode: 'whole_word' }
    );

    // Standard dotted queries in Central search remain completely unchanged
    assert.equal(centralAfter.totalMatches, centralBefore.totalMatches);
    assert.equal(centralAfter.uniqueAyahsCount, centralBefore.uniqueAyahsCount);
    assert.equal(centralDotlessQueryAfter.totalMatches, centralDotlessQueryBefore.totalMatches);

    // When dotless search is OFF (default), explicit dotless glyphs MUST strictly return 0 across Central Search
    assert.equal(
      centralEngine.search('ىوڡٮوں', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
      0,
      'Central Search must reject ىوڡٮوں when dotless search is disabled'
    );
    assert.equal(
      centralEngine.search('ٮسوره', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
      0,
      'Central Search must reject ٮسوره when dotless search is disabled'
    );

    // When dotlessSearch is explicitly enabled, Central Search matches all dotless glyphs cleanly
    assert.equal(
      centralEngine.search('ىوڡٮوں', { mode: 'orthographic', reading: 'hafs', dotlessSearch: true }).totalMatches,
      11,
      'Central Search must find all 11 Hafs يُوقِنُونَ occurrences for ىوڡٮوں when dotlessSearch=true'
    );
    assert.equal(
      centralEngine.search('ىوڡٮوں', { mode: 'mushaf_rasm', reading: 'warsh', dotlessSearch: true }).totalMatches,
      11,
      'Central Search mushaf_rasm mode must find all 11 Warsh يُوقِنُونَ occurrences for ىوڡٮوں when dotlessSearch=true'
    );
    assert.equal(
      centralEngine.search('رٮ', { mode: 'orthographic', reading: 'hafs', dotlessSearch: true }).totalMatches,
      searchCorpusWithStandard(hafsCorpus, 'رٮ', DOTLESS_CATEGORIES_PROFILE, {
        dotlessMatchMode: 'reader_dotless',
        daggerAlifMode: 'as_alif',
      }).totalMatches,
      'Central Search must match dotless رٮ identically to reader_dotless mode across QuranReader and all labs'
    );
    assert.equal(
      centralEngine.isTextMatch('يُوقِنُونَ', 'ىوڡٮوں', { mode: 'orthographic', dotlessSearch: true }),
      true
    );
    assert.equal(
      centralEngine.isTextMatch('يُوقِنُونَ', 'ىوڡٮوں', { mode: 'orthographic', dotlessSearch: false }),
      false
    );
    assert.equal(
      centralEngine.findMatchesInText('قَالُوا يُوقِنُونَ', 'ىوڡٮوں', { mode: 'orthographic', dotlessSearch: true })[0]?.matchedSlice,
      'يُوقِنُونَ'
    );
    assert.equal(
      centralEngine.search('ىوڡٮوں / الله', { mode: 'orthographic', reading: 'hafs', dotlessSearch: true }).termResults[0]?.totalMatches,
      11,
      'Mixed multi-term slash query must resolve dotless and dotted terms independently when dotlessSearch=true'
    );

    // Statistical standards search depends SOLELY on activeProfile, NOT reader display preferences
    assert.equal(stdAfterDotless.totalMatches, stdBeforeDotless.totalMatches);
    assert.equal(stdAfterBase.totalMatches, stdBeforeBase.totalMatches);
  } finally {
    env.restore();
  }
});

test('4. Hafs & Warsh support, UTF-16 offset accuracy, and contiguous highlight invariants', () => {
  // Warsh uses dotless yaa (فِى / اِ۬لرَّحِيمِ), Hafs uses ي
  const hafsFi = searchCorpusWithStandard(hafsCorpus, 'ڡى', DOTLESS_CATEGORIES_PROFILE, {
    boundaryMode: 'whole_word',
  });
  const warshFi = searchCorpusWithStandard(warshCorpus, 'ڡى', DOTLESS_CATEGORIES_PROFILE, {
    boundaryMode: 'whole_word',
  });
  assert.ok(hafsFi.totalMatches > 1000, `Expected >1000 Hafs matches for dotless 'ڡى', got ${hafsFi.totalMatches}`);
  assert.ok(warshFi.totalMatches > 1000, `Expected >1000 Warsh matches for dotless 'ڡى', got ${warshFi.totalMatches}`);
  // Both فِي (Hafs) and فِى (Warsh) match 'ڡى' and 'فى' and 'قي'
  const warshQi = searchCorpusWithStandard(warshCorpus, 'قي', DOTLESS_CATEGORIES_PROFILE, {
    boundaryMode: 'whole_word',
  });
  assert.equal(warshQi.totalMatches, warshFi.totalMatches);

  // Genuine Hafs vs Warsh difference check: مَٰلِكِ (Hafs 1:4) vs مَلِكِ (Warsh 1:3) / full counts
  const hafsMalik = searchCorpusWithStandard(hafsCorpus, 'ٮسم الله', DOTLESS_CATEGORIES_PROFILE);
  const warshMalik = searchCorpusWithStandard(warshCorpus, 'ٮسم الله', DOTLESS_CATEGORIES_PROFILE);
  assert.ok(hafsMalik.totalMatches > 0 && warshMalik.totalMatches > 0);
  // Warsh 1:2 is اَ۬لرَّحْمَٰنِ اِ۬لرَّحِيمِ, Hafs 1:2 is ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
  const hafsFatiha = searchCorpusWithStandard(hafsCorpus, 'الخمد لله', DOTLESS_CATEGORIES_PROFILE, {
    surahFilter: [1],
  });
  const warshFatiha = searchCorpusWithStandard(warshCorpus, 'الخمد لله', DOTLESS_CATEGORIES_PROFILE, {
    surahFilter: [1],
  });
  assert.equal(hafsFatiha.matches[0]?.surahNumber, 1);
  assert.equal(hafsFatiha.matches[0]?.ayahNumber, 2);
  assert.equal(warshFatiha.matches[0]?.surahNumber, 1);
  assert.equal(warshFatiha.matches[0]?.ayahNumber, 1);

  // Exact UTF-16 offset provenance + contiguous highlight segments across Hafs & Warsh
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    for (const query of ['رٮ العلمىن', 'ڡل هو', 'ٮسم / الرحىم', 'الصلوه']) {
      const res = searchCorpusWithStandard(corpus, query, DOTLESS_CATEGORIES_PROFILE);
      assert.ok(res.totalMatches > 0, `${label} query "${query}" must return matches`);

      const byAyah = new Map<string, typeof res.matches>();
      for (const m of res.matches) {
        assert.ok(
          m.rawMatchStart >= 0 &&
            m.rawMatchEnd > m.rawMatchStart &&
            m.rawMatchEnd <= m.rawAyahText.length,
          `${label} invalid span bounds in ${m.surahNumber}:${m.ayahNumber}`
        );
        assert.equal(
          m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd),
          m.matchedSlice,
          `${label} matchedSlice mismatch in ${m.surahNumber}:${m.ayahNumber}`
        );
        assert.equal(
          normalizeTextForStatisticalStandard(m.matchedSlice, DOTLESS_CATEGORIES_PROFILE).text,
          m.transformedTerm,
          `${label} normalized slice must match transformedTerm in ${m.surahNumber}:${m.ayahNumber}`
        );
        const key = `${m.surahNumber}:${m.ayahNumber}`;
        const arr = byAyah.get(key) ?? [];
        arr.push(m);
        byAyah.set(key, arr);
      }

      // Check gap-free highlight reconstruction on up to 50 ayahs per query
      let checked = 0;
      for (const group of byAyah.values()) {
        if (checked++ >= 50) break;
        const raw = group[0].rawAyahText;
        const segments = buildHighlightSegments(
          raw,
          group.map((g) => ({
            rawStart: g.rawMatchStart,
            rawEnd: g.rawMatchEnd,
            term: g.term,
            termIndex: g.termIndex,
          }))
        );
        assert.equal(
          segments.map((s) => s.text).join(''),
          raw,
          `${label} highlight segments must reconstruct exact original ayah text`
        );
        assert.ok(segments.some((s) => s.isMatch));
      }
    }
  }
});

test('5. Partial search, phrases, trailing-space boundary, whole-word, multi-term (/), and invalid syntax', () => {
  const text = 'قُلْ هُوَ ٱللَّهُ قَلِيلًا فَلَمَّا ثَقُلْ';

  // Partial (default 'none'): matches قُلْ, قَلِيلًا, فَلَمَّا, ثَقُلْ
  const partialMatches = findStandardsMatchesInText(text, 'فل', DOTLESS_CATEGORIES_PROFILE);
  assert.deepEqual(
    partialMatches.map((m) => m.matchedSlice),
    ['قُلْ', 'قَلِ', 'فَلَ', 'قُلْ']
  );

  // Trailing space ('ends_at_word_boundary'): matches قُلْ and ثَقُلْ only
  const trailingMatches = findStandardsMatchesInText(text, 'فل ', DOTLESS_CATEGORIES_PROFILE);
  assert.deepEqual(
    trailingMatches.map((m) => m.matchedSlice),
    ['قُلْ', 'قُلْ']
  );

  // Whole word: matches standalone قُلْ only
  const wholeMatches = findStandardsMatchesInText(text, 'فل', DOTLESS_CATEGORIES_PROFILE, {
    boundaryMode: 'whole_word',
  });
  assert.deepEqual(
    wholeMatches.map((m) => m.matchedSlice),
    ['قُلْ']
  );

  // Phrase match across waqf mark (Hafs 2:2 contains فِيهِ ۛ هُدًۭى)
  const hafs2_2 = hafsCorpus[1].ayahs[1].textUthmani;
  const phraseMatch = findStandardsMatchesInText(hafs2_2, 'ڡىه هدى', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(phraseMatch.length, 1);
  assert.ok(phraseMatch[0].matchedSlice.includes('فِيهِ'));
  assert.ok(phraseMatch[0].matchedSlice.includes('هُدًۭى'));

  // Phrase with trailing space
  const phraseTrail = findStandardsMatchesInText(
    'بِسْمِ ٱللَّهِ ٱللَّهُمَّ',
    'ٮسم الله ',
    DOTLESS_CATEGORIES_PROFILE
  );
  assert.equal(phraseTrail.length, 1);
  assert.equal(phraseTrail[0].matchedSlice, 'بِسْمِ ٱللَّهِ');

  // Multi-term `/` with mixed per-term trailing space
  const multi = findStandardsMatchesInText(
    'قُلْ فَلَمَّا بِسْمِ',
    'فل / تسم',
    DOTLESS_CATEGORIES_PROFILE
  );
  assert.equal(multi.length, 2);
  assert.equal(multi[0].termIndex, 0);
  assert.equal(multi[0].matchedSlice, 'قُلْ');
  assert.equal(multi[1].termIndex, 1);
  assert.equal(multi[1].matchedSlice, 'بِسْمِ');

  // Invalid trailing `/` strictly rejected
  const invalidRes = searchCorpusWithStandard(hafsCorpus, 'بسم /', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(invalidRes.parsedQuery.kind, 'invalid');
  assert.equal(invalidRes.totalMatches, 0);
  assert.equal(isStandardsTextMatch(hafs2_2, 'بسم /', DOTLESS_CATEGORIES_PROFILE), false);
});

test('6. Interactive StatisticalStandardsLab UI: dynamic switching between Baseline and Dotless updates search without reload', async () => {
  const env = installDomShim();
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
            QuranCorpusProvider,
            null,
            React.createElement(
              StatisticalStandardsProvider,
              null,
              React.createElement(StatisticalStandardsLab, null)
            )
          )
        )
      );
    });

    // 1. Switch to Surahs view & confirm dotless surah search reacts to active standard
    const searchInput = env.findElements(
      container,
      (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'تصفية النتائج'
    )[0];
    assert.ok(searchInput);

    const surahsBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('السور (114)')
    )[0];
    await env.clickElement(surahsBtn);

    await env.changeInput(searchInput, 'الٮڡره');
    assert.ok(
      container.textContent.includes('لا توجد سور مطابقة'),
      'Under BASELINE, dotless query الٮڡره must not match البقرة'
    );

    // 2. Checkbox is visible under BASELINE too and defaults to unchecked (dotted)
    const getLabCheckbox = () => {
      const lbl = env.findElements(
        container,
        (el) => el.getAttribute('data-testid') === 'lab-dotless-search-checkbox'
      )[0];
      assert.ok(lbl, 'Lab dotless search checkbox must be visible under all standards');
      const input = env.findElements(
        lbl,
        (el) => el.tagName === 'INPUT' && ((el as { type?: string }).type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      assert.ok(input);
      return { lbl, input };
    };
    const toggleLabCheckbox = async (checked: boolean) => {
      const { input } = getLabCheckbox();
      const propKey = Object.keys(input).find((k) => k.startsWith('__reactProps$'));
      assert.ok(propKey && typeof input[propKey]?.onChange === 'function');
      await act(async () => {
        input[propKey].onChange({
          target: { checked },
          currentTarget: { checked },
          preventDefault: () => {},
          stopPropagation: () => {},
        });
      });
    };

    assert.equal(getLabCheckbox().lbl.getAttribute('data-checked'), 'false');

    // Switch to Dotless standard WITHOUT reload (default dotted search remains unchecked)
    const radios = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.getAttribute('role') === 'radio'
    );
    const dotlessRadio = radios[1];
    const baselineRadio = radios[0];
    assert.ok(dotlessRadio && baselineRadio);
    await env.clickElement(dotlessRadio);

    assert.ok(
      container.textContent.includes('لا توجد سور مطابقة'),
      'Default dotted search must not match الٮڡره even after switching to DOTLESS standard'
    );

    // Check [✓] بلا تنقيط -> immediately matches سورة البقرة
    await toggleLabCheckbox(true);
    assert.ok(
      container.textContent.includes('البقرة'),
      'After checking dotless search, الٮڡره must immediately match سورة البقرة without reload'
    );

    // 3. Switch to the Quran Search tab inside StatisticalStandardsLab
    const quranSearchBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('البحث في المصحف')
    )[0];
    assert.ok(quranSearchBtn, 'StatisticalStandardsLab must expose البحث في المصحف tab');
    await env.clickElement(quranSearchBtn);

    await env.changeInput(searchInput, 'رت العلمىن');
    const summaryDotless = env.findElements(
      container,
      (el) => el.getAttribute('data-testid') === 'standards-search-summary'
    )[0];
    assert.ok(summaryDotless, 'Dotless query رت العلمىن must produce results summary when dotless checkbox is checked');
    assert.ok(
      container.textContent.includes('رٮ العلمىں'),
      'Default reader_dotless preview must display رٮ العلمىں'
    );
    assert.ok(
      !container.textContent.includes('(1:2)'),
      'With default dagger alif=as_alif, رت العلمىن must NOT falsely match رَبِّ ٱلْعَٰلَمِينَ'
    );
    const ignoreDaggerBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'تجاهلها'
    )[0];
    assert.ok(ignoreDaggerBtn, 'Must expose dagger alif ignore toggle button');
    await env.clickElement(ignoreDaggerBtn);
    assert.ok(
      container.textContent.includes('(1:2)'),
      'After toggling dagger alif to تجاهلها, must match Al-Fatiha 1:2 (رَبِّ ٱلْعَٰلَمِينَ)'
    );

    // 3b. Switch to فئات العد mode -> preview switches to category form رٮ العلمىن
    const categoryModeBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'فئات العد'
    )[0];
    assert.ok(categoryModeBtn, 'Must expose فئات العد toggle button');
    await env.clickElement(categoryModeBtn);
    assert.ok(
      container.textContent.includes('رٮ العلمىن'),
      'Category mode transformed query preview must display رٮ العلمىن'
    );

    // 4. Switch back to BASELINE while dotless checkbox stays checked -> dotless overlay keeps matching (noon/dagger controls hidden)
    await env.changeInput(searchInput, 'رت العالمىن');
    await env.clickElement(baselineRadio);
    assert.equal(getLabCheckbox().lbl.getAttribute('data-checked'), 'true');
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-dotless-match-mode-control').length,
      0,
      'Noon mode controls must stay hidden under BASELINE even when dotless checkbox is checked'
    );
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-dagger-alif-control').length,
      0,
      'Dagger alif control must stay hidden under BASELINE even when dotless checkbox is checked'
    );
    assert.ok(
      !container.textContent.includes('لا توجد مواضع مطابقة'),
      'Overlay dotless search must keep matching رت العالمىن under BASELINE while checkbox is checked'
    );

    // Unchecking dotless checkbox immediately clears dotless matches
    await toggleLabCheckbox(false);
    assert.ok(
      container.textContent.includes('لا توجد مواضع مطابقة'),
      'Unchecking dotless search under BASELINE must immediately clear dotless matches for رت العالمىن'
    );

    // 5. Central search remains completely unaffected (off)
    assert.equal(
      getSharedSearchEngine().search('رت العالمىن', { mode: 'orthographic', reading: 'hafs' })
        .totalMatches,
      0
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    resetGlobalDotlessSearchConfig();
    env.restore();
  }
});

test('7. Regression fixes: waqf/space boundary, shaddah gemination start offset, and maddah duplicate suppression (Hafs, Warsh & custom profiles)', () => {
  // === 7a. Waqf marks preceded by whitespace must NOT bleed into match slice or stripped highlights ===
  const hafs2_45 = hafsCorpus[1].ayahs[44].textUthmani; // ... وَٱلصَّلَوٰةِ ۚ وَإِنَّهَا ...
  const waqfMatches = findStandardsMatchesInText(hafs2_45, 'الصلوه', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(waqfMatches.length, 1);
  assert.equal(waqfMatches[0].matchedSlice, 'ٱلصَّلَوٰةِ');
  assert.ok(!waqfMatches[0].matchedSlice.includes(' '), 'Match must not include trailing space');
  assert.ok(!waqfMatches[0].matchedSlice.includes('ۚ'), 'Match must not include following waqf sign');

  const disp2_45 = transformQuranTextForDisplay(hafs2_45, {
    removeDots: false,
    stripTashkeel: true,
  });
  const mapped2_45 = disp2_45.mapSpan({
    rawStart: waqfMatches[0].rawStart,
    rawEnd: waqfMatches[0].rawEnd,
    term: waqfMatches[0].term,
    termIndex: 0,
  });
  assert.equal(
    disp2_45.text.slice(mapped2_45.rawStart, mapped2_45.rawEnd),
    'الصلوة',
    'Stripped highlight slice must have zero trailing space'
  );

  // Corpus-wide check on Hafs & Warsh: stripped mapped highlight slice ALWAYS equals stripped matchedSlice
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    for (const [profile, query] of [
      [DOTLESS_CATEGORIES_PROFILE, 'الصلوه'],
      [ADVANCED_PHONETIC_PROFILE, 'الرحمان'],
    ] as const) {
      const res = searchCorpusWithStandard(corpus, query, profile);
      assert.ok(res.totalMatches > 0);
      for (const m of res.matches) {
        assert.ok(
          !/\s$/.test(m.matchedSlice),
          `${label} ${m.surahNumber}:${m.ayahNumber} must not end with whitespace: ${JSON.stringify(m.matchedSlice)}`
        );
        const disp = transformQuranTextForDisplay(m.rawAyahText, {
          removeDots: false,
          stripTashkeel: true,
        });
        const span = disp.mapSpan({
          rawStart: m.rawMatchStart,
          rawEnd: m.rawMatchEnd,
          term: m.term,
          termIndex: m.termIndex,
        });
        const strippedRaw = transformQuranTextForDisplay(m.matchedSlice, {
          removeDots: false,
          stripTashkeel: true,
        }).text;
        assert.equal(
          disp.text.slice(span.rawStart, span.rawEnd),
          strippedRaw,
          `${label} ${m.surahNumber}:${m.ayahNumber} stripped highlight mismatch`
        );
      }
    }
  }

  // Phrase spanning a waqf mark (Hafs 2:2) still matches cleanly
  const hafs2_2 = hafsCorpus[1].ayahs[1].textUthmani;
  const phraseAcrossWaqf = findStandardsMatchesInText(hafs2_2, 'ڡىه هدى', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(phraseAcrossWaqf.length, 1);
  assert.ok(phraseAcrossWaqf[0].matchedSlice.includes('فِيهِ'));
  assert.ok(phraseAcrossWaqf[0].matchedSlice.includes('هُدًۭى'));

  // === 7b. Shaddah gemination must start match spans at the base letter, never U+0651 ===
  const shaddahBase = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_shaddah_gemination',
    name: 'معيار اختبار الشدة',
    isBuiltIn: false,
    contextualRules: BASELINE_STANDARD_PROFILE.contextualRules.map((r) =>
      r.id === 'rule_shaddah_gemination' ? { ...r, enabled: true } : r
    ),
  };
  const shaddahProfile: StatisticalStandardProfile = {
    ...shaddahBase,
    hash: computeStatisticalProfileHash(shaddahBase),
  };

  // Direct reproduction on Hafs 2:5 (مِّن رَّبِّهِمْ)
  const hafs2_5 = hafsCorpus[1].ayahs[4].textUthmani;
  const rbb2_5 = findStandardsMatchesInText(hafs2_5, 'ربب', shaddahProfile);
  assert.equal(rbb2_5.length, 1);
  assert.equal(rbb2_5[0].matchedSlice, 'رَّبِّ');
  assert.notEqual(rbb2_5[0].matchedSlice[0], '\u0651');

  // Corpus-wide check on BOTH Hafs & Warsh for shaddah gemination
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    const res = searchCorpusWithStandard(corpus, 'ربب', shaddahProfile);
    assert.ok(res.totalMatches > 900, `Expected >900 ${label} matches for ربب, got ${res.totalMatches}`);
    for (const m of res.matches) {
      assert.notEqual(
        m.matchedSlice[0],
        '\u0651',
        `${label} ${m.surahNumber}:${m.ayahNumber} must not start with shaddah: ${JSON.stringify(m.matchedSlice)}`
      );
      assert.equal(
        m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd),
        m.matchedSlice
      );
      assert.ok(
        normalizeTextForStatisticalStandard(m.matchedSlice, shaddahProfile).text.includes('ربب'),
        `${label} ${m.surahNumber}:${m.ayahNumber} normalized slice must contain ربب`
      );
    }
    // Single-letter search on geminated letter does not return duplicate identical spans
    const seen = new Set<string>();
    const resSingle = searchCorpusWithStandard(corpus, 'ر', shaddahProfile, { surahFilter: [2] });
    for (const m of resSingle.matches) {
      const k = `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`;
      assert.equal(seen.has(k), false, `${label} duplicate span found: ${k}`);
      seen.add(k);
    }
  }

  // === 7c. Maddah expansion deduplicates identical (rawStart, rawEnd) spans without losing distinct hits ===
  const maddahBase = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_maddah_expansion',
    name: 'معيار اختبار المد',
    isBuiltIn: false,
    contextualRules: BASELINE_STANDARD_PROFILE.contextualRules.map((r) =>
      r.id === 'rule_maddah_expansion' ? { ...r, enabled: true } : r
    ),
  };
  const maddahProfile: StatisticalStandardProfile = {
    ...maddahBase,
    hash: computeStatisticalProfileHash(maddahBase),
  };

  const singleAlifInMaddah = findStandardsMatchesInText('أَآتَيْنَٰهُمْ', 'ا', maddahProfile);
  assert.deepEqual(
    singleAlifInMaddah.map((m) => ({ rawStart: m.rawStart, rawEnd: m.rawEnd, slice: m.matchedSlice })),
    [
      { rawStart: 0, rawEnd: 2, slice: 'أَ' },
      { rawStart: 2, rawEnd: 3, slice: 'آ' },
    ]
  );

  // Distinct matches of single letter in multi-maddah text are all preserved
  const distinctMulti = findStandardsMatchesInText('آدَمَ آيَةٌ', 'ا', maddahProfile);
  assert.equal(distinctMulti.length, 2);
  assert.deepEqual(
    distinctMulti.map((m) => m.matchedSlice),
    ['آ', 'آ']
  );
  assert.notEqual(distinctMulti[0].rawStart, distinctMulti[1].rawStart);

  // Multi-term `/` (no space before slash) keeps separate term entries even when targeting the same letter
  const multiTermSame = findStandardsMatchesInText('آدَمَ', 'ا/أ', maddahProfile);
  assert.equal(multiTermSame.length, 2);
  assert.deepEqual(
    multiTermSame.map((m) => m.termIndex),
    [0, 1]
  );

  // Corpus-wide uniqueness per term across Hafs & Warsh for single 'ا' under maddah expansion
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    const res = searchCorpusWithStandard(corpus, 'ا', maddahProfile, { surahFilter: [2] });
    assert.ok(res.totalMatches > 100);
    const seen = new Set<string>();
    for (const m of res.matches) {
      const k = `${m.termIndex}:${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`;
      assert.equal(seen.has(k), false, `${label} duplicate maddah span found: ${k}`);
      seen.add(k);
    }
    // Check that 'اامن' matches remain intact
    const aaman = searchCorpusWithStandard(corpus, 'اامن', maddahProfile);
    assert.ok(aaman.totalMatches > 300, `${label} expected >300 matches for اامن, got ${aaman.totalMatches}`);
  }
});

test('8. Reader-dotless alignment (ىوڡٮوں), mode toggle, dotless results display toggle, and zero duplicates (Hafs & Warsh)', async () => {
  // === 8a. Engine-level verification across Hafs & Warsh ===
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    const resReader = searchCorpusWithStandard(corpus, 'ىوڡٮوں', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
    });
    const resCategory = searchCorpusWithStandard(corpus, 'ىوڡنون', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
    });
    const resDotted = searchCorpusWithStandard(corpus, 'يوقنون', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
    });
    const resStrictCatReaderQuery = searchCorpusWithStandard(
      corpus,
      'ىوڡٮوں',
      DOTLESS_CATEGORIES_PROFILE,
      { dotlessMatchMode: 'category' }
    );
    const resStrictCatStandardQuery = searchCorpusWithStandard(
      corpus,
      'ىوڡنون',
      DOTLESS_CATEGORIES_PROFILE,
      { dotlessMatchMode: 'category' }
    );

    // All three forms yield identical 11/11 hits in reader_dotless mode with zero duplicates
    assert.equal(resReader.totalMatches, 11, `${label} ىوڡٮوں in reader_dotless must return 11`);
    assert.equal(resReader.uniqueAyahsCount, 11);
    assert.equal(resCategory.totalMatches, 11, `${label} ىوڡنون in reader_dotless must return 11`);
    assert.equal(resDotted.totalMatches, 11, `${label} يوقنون in reader_dotless must return 11`);

    const spanSet = (res: typeof resReader) =>
      res.matches.map((m) => `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`);
    assert.deepEqual(spanSet(resCategory), spanSet(resReader));
    assert.deepEqual(spanSet(resDotted), spanSet(resReader));
    assert.equal(new Set(spanSet(resReader)).size, resReader.totalMatches);

    // Strict category mode keeps noon independent
    assert.equal(resStrictCatReaderQuery.totalMatches, 0, `${label} ىوڡٮوں in category mode must return 0`);
    assert.equal(resStrictCatStandardQuery.totalMatches, 11);

    // Partial queries ending with raw Arabic ن find medial ن in يُوقِنُونَ with zero duplicates
    for (const partialQ of ['يوقن', 'ىوڡن']) {
      const partialRes = searchCorpusWithStandard(corpus, partialQ, DOTLESS_CATEGORIES_PROFILE, {
        dotlessMatchMode: 'reader_dotless',
      });
      assert.ok(partialRes.totalMatches >= 11, `${label} partial "${partialQ}" must include all 11 يُوقِنُونَ`);
      const keys = spanSet(partialRes);
      assert.equal(new Set(keys).size, partialRes.totalMatches, `${label} zero duplicates for "${partialQ}"`);
      for (const m of resReader.matches) {
        assert.ok(
          partialRes.matches.some(
            (pm) => pm.surahNumber === m.surahNumber && pm.ayahNumber === m.ayahNumber && pm.rawMatchStart === m.rawMatchStart
          ),
          `${label} partial "${partialQ}" missing ${m.surahNumber}:${m.ayahNumber}`
        );
      }
    }

    // Highlight offset accuracy when displayed as dotless WITH stripTashkeel
    for (const m of resReader.matches) {
      const disp = transformQuranTextForDisplay(m.rawAyahText, {
        removeDots: true,
        stripTashkeel: true,
      });
      const mapped = disp.mapSpan({
        rawStart: m.rawMatchStart,
        rawEnd: m.rawMatchEnd,
        term: m.term,
        termIndex: 0,
      });
      assert.equal(
        disp.text.slice(mapped.rawStart, mapped.rawEnd),
        'ىوڡٮوں',
        `${label} dotless display highlight in ${m.surahNumber}:${m.ayahNumber} must slice to ىوڡٮوں`
      );
    }
  }

  // Final-position non-collision: explicit ں only matches final/isolated ن, not final ب/ت/ث
  assert.equal(
    isStandardsTextMatch('رَنّ', 'رٮ', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
    false
  );
  assert.equal(
    isStandardsTextMatch('رَبِّ', 'رں', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
    false
  );
  assert.equal(
    isStandardsTextMatch('رَبِّ', 'رٮ', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
    true
  );
  assert.equal(
    isStandardsTextMatch('رَنّ', 'رں', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
    true
  );

  // Statistical counting remains untouched; Central Search respects dotlessSearch flag strictly
  const countsCheck = analyzeTextWithStandard('يُوقِنُونَ رَبِّ', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(countsCheck.categoryCounts['noon'], 2, 'DOTLESS counting must still keep ن distinct');
  assert.equal(countsCheck.categoryCounts['baa_dotless'], 1, 'DOTLESS counting must still count ب separately');
  assert.equal(
    getSharedSearchEngine().search('ىوڡٮوں', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
    0,
    'Central Search must return 0 for explicit dotless query ىوڡٮوں when disabled'
  );
  assert.equal(
    getSharedSearchEngine().search('ىوڡٮوں', { mode: 'orthographic', reading: 'hafs', dotlessSearch: true }).totalMatches,
    11,
    'Central Search must return 11 for explicit dotless query ىوڡٮوں when dotlessSearch=true'
  );

  // === 8b. Interactive StandardsQuranSearchPanel UI verification ===
  const env = installDomShim();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const renderPanel = async (
    corpus: QuranSurahCorpus[],
    mushaf: 'kufi' | 'madani',
    query: string,
    profile: StatisticalStandardProfile,
    hideTashkeel: boolean
  ) => {
    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(StandardsQuranSearchPanel, {
            corpus,
            query,
            activeProfile: profile,
            activeStandardLabel: profile.name,
            activeMushaf: mushaf,
            hideTashkeel,
          })
        )
      );
    });
  };

  try {
    // 1. Default state under DOTLESS: search is DOTTED (checkbox unchecked) & dotless results display OFF
    await renderPanel(hafsCorpus, 'kufi', 'ىوڡٮوں', DOTLESS_CATEGORIES_PROFILE, true);
    const panel = () =>
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-quran-search-panel')[0];
    const togglePanelDotlessCheckbox = async (checked: boolean) => {
      const lbl = env.findElements(
        container,
        (el) => el.getAttribute('data-testid') === 'standards-search-dots-mode-control'
      )[0];
      assert.ok(lbl, 'Dotless search checkbox must exist under all standards');
      const input = env.findElements(
        lbl,
        (el) => el.tagName === 'INPUT' && ((el as { type?: string }).type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      assert.ok(input);
      const propKey = Object.keys(input).find((k) => k.startsWith('__reactProps$'));
      assert.ok(propKey && typeof input[propKey]?.onChange === 'function');
      await act(async () => {
        input[propKey].onChange({
          target: { checked },
          currentTarget: { checked },
          preventDefault: () => {},
          stopPropagation: () => {},
        });
      });
    };

    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotted');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'none');
    assert.equal(panel().getAttribute('data-dotless-results'), 'false');
    assert.ok(container.textContent.includes('التطابقات: 0'));

    // Check [✓] بلا تنقيط -> enables reader_dotless & finds all 11
    await togglePanelDotlessCheckbox(true);
    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotless');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'reader_dotless');
    assert.ok(container.textContent.includes('التطابقات: 11'));
    assert.ok(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-matched-slice')[0]?.textContent === 'يوقنون',
      'Default results display must stay dotted (يوقنون)'
    );

    // 2. Toggle dotless results button ON -> renders ىوڡٮوں in matched slices and ayahs
    const dotlessResultsBtn = env.findElements(
      container,
      (el) => el.getAttribute('data-testid') === 'standards-toggle-dotless-results'
    )[0];
    assert.ok(dotlessResultsBtn);
    assert.equal(dotlessResultsBtn.getAttribute('aria-pressed'), 'false');
    await env.clickElement(dotlessResultsBtn);
    assert.equal(panel().getAttribute('data-dotless-results'), 'true');
    assert.equal(dotlessResultsBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-matched-slice')[0]?.textContent,
      'ىوڡٮوں',
      'With dotless results enabled, matched slice must render as ىوڡٮوں'
    );

    // 3. Same UI flow in Warsh
    await renderPanel(warshCorpus, 'madani', 'ىوڡٮوں', DOTLESS_CATEGORIES_PROFILE, true);
    assert.ok(container.textContent.includes('التطابقات: 11'));
    assert.ok(container.textContent.includes('(2:3)'));
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-matched-slice')[0]?.textContent,
      'ىوڡٮوں'
    );

    // 4. Switch matching mode to فئات العد -> ىوڡٮوں drops to 0, then back to رسم القارئ -> restores 11
    const categoryBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'فئات العد'
    )[0];
    const readerBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'رسم القارئ'
    )[0];
    await env.clickElement(categoryBtn);
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'category');
    assert.ok(container.textContent.includes('التطابقات: 0'));

    await env.clickElement(readerBtn);
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'reader_dotless');
    assert.ok(container.textContent.includes('التطابقات: 11'));

    // 5. Switch to BASELINE -> checkbox remains visible, noon/dotless-results controls vanish
    await renderPanel(hafsCorpus, 'kufi', 'يوقنون', BASELINE_STANDARD_PROFILE, false);
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-search-dots-mode-control').length,
      1
    );
    assert.equal(panel().getAttribute('data-dotless-results'), 'false');
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-dotless-match-mode-control').length,
      0
    );
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-toggle-dotless-results').length,
      0
    );
    assert.ok(container.textContent.includes('التطابقات: 11'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});

test('9. StandardsQuranSearchPanel UI: 3 noon options + dagger alif toggle on Warsh سورة + distinct standalone hamza', async () => {
  const env = installDomShim();
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container);

  const renderPanel = async (
    corpus: QuranSurahCorpus[],
    mushaf: 'kufi' | 'madani',
    query: string,
    profile: StatisticalStandardProfile = DOTLESS_CATEGORIES_PROFILE
  ) => {
    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(StandardsQuranSearchPanel, {
            corpus,
            query,
            activeProfile: profile,
            activeStandardLabel: profile.name,
            activeMushaf: mushaf,
            hideTashkeel: false,
          })
        )
      );
    });
  };

  try {
    await renderPanel(warshCorpus, 'madani', 'سورة');
    const panel = () =>
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-quran-search-panel')[0];
    const dotsLabel = () =>
      env.findElements(
        container,
        (el) => el.getAttribute('data-testid') === 'standards-search-dots-mode-control'
      )[0];
    const dotsCheckbox = () =>
      env.findElements(
        dotsLabel(),
        (el) => el.tagName === 'INPUT' && ((el as unknown as { type?: string }).type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
    const toggleCheckbox = async (el: any, checked: boolean) => {
      const propKey = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
      assert.ok(propKey && typeof el[propKey]?.onChange === 'function', 'Checkbox must expose onChange');
      await act(async () => {
        el[propKey].onChange({
          target: { checked },
          currentTarget: { checked },
          preventDefault: () => {},
          stopPropagation: () => {},
        });
      });
    };

    // Default state is dotted (checkbox unchecked)
    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotted');
    assert.equal(dotsLabel().getAttribute('data-checked'), 'false');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'none');
    assert.equal(panel().getAttribute('data-dagger-alif-mode'), 'none');
    assert.ok(container.textContent.includes('التطابقات: 11'));

    // Check [✓] بلا تنقيط under DOTLESS standard -> Warsh سورة = 12 (dagger as_alif)
    await toggleCheckbox(dotsCheckbox(), true);
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'reader_dotless');
    assert.equal(panel().getAttribute('data-dagger-alif-mode'), 'as_alif');
    assert.equal(panel().getAttribute('data-standalone-hamza-mode'), 'distinct');
    assert.equal(panel().getAttribute('data-dotless-results'), 'false');
    assert.ok(container.textContent.includes('التطابقات: 12'));

    const ignoreBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'تجاهلها'
    )[0];
    assert.ok(ignoreBtn, 'Dagger alif ignore toggle must exist in search bar');
    await env.clickElement(ignoreBtn);
    assert.equal(panel().getAttribute('data-dagger-alif-mode'), 'ignore');
    assert.ok(container.textContent.includes('التطابقات: 13'));

    const mergedBtn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'دمج شامل'
    )[0];
    assert.ok(mergedBtn, 'Merged noon option must exist in search bar');
    await env.clickElement(mergedBtn);
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'merged_noon');

    // Toggle back to dotted -> 11
    await toggleCheckbox(dotsCheckbox(), false);
    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotted');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'none');
    assert.equal(panel().getAttribute('data-dagger-alif-mode'), 'none');
    assert.ok(container.textContent.includes('التطابقات: 11'));

    // Toggle back to dotless -> 13
    await toggleCheckbox(dotsCheckbox(), true);
    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotless');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'merged_noon');
    assert.ok(container.textContent.includes('التطابقات: 13'));

    // Under BASELINE standard, checkbox MUST stay visible while noon/dagger-alif controls stay hidden
    await renderPanel(hafsCorpus, 'kufi', 'سورة', BASELINE_STANDARD_PROFILE);
    assert.ok(dotsLabel(), 'Dotless checkbox must stay visible under BASELINE');
    assert.equal(panel().getAttribute('data-search-dots-mode'), 'dotless');
    assert.equal(panel().getAttribute('data-dotless-match-mode'), 'reader_dotless');
    assert.equal(panel().getAttribute('data-dagger-alif-mode'), 'as_alif');
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-dotless-match-mode-control').length,
      0
    );
    assert.equal(
      env.findElements(container, (el) => el.getAttribute('data-testid') === 'standards-dagger-alif-control').length,
      0
    );
    assert.ok(container.textContent.includes('التطابقات: 13'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    env.restore();
  }
});


