import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import kufiLetterStatsRaw from '../src/data/letterStats_fatihah.json';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  BASELINE_STANDARD_PROFILE,
  computeStatisticalProfileHash,
} from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  computeSharedVocabulary,
} from '../src/utils/lexicalFilters';
import {
  LexicalFilterControlPanel,
  analyzeSurahLexiconWithStandard,
  getStandardLexicalRulesSignature,
  resolveEffectiveLexicalOptionsForProfile,
  resolveEffectiveNormalizationLevel,
} from '../src/components/LexicalFilterControlPanel';
import { SurahDetailModal } from '../src/components/SurahDetailModal';
import { SurahComparator } from '../src/components/SurahComparator';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';

const ROOT = process.cwd();
const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];
const kufiLetterStats = kufiLetterStatsRaw as unknown as LetterStatsData;

function makeProfileWithRules(
  overrides: Partial<StatisticalStandardProfile['wordRules']>,
  id = 'batch4c_fixed_id'
): StatisticalStandardProfile {
  const base: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id,
    name: `معيار اختبار 4C`,
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      ...overrides,
    },
  };
  return { ...base, hash: computeStatisticalProfileHash(base) };
}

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

    get options() {
      const opts: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && n.tagName === 'OPTION') {
          opts.push(n);
        }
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
        if (n instanceof MockElement && n.classList.contains(target)) {
          res.push(n);
        }
        n.childNodes.forEach(walk);
      };
      this.childNodes.forEach(walk);
      return res;
    }

    getElementsByTagName(tag: string) {
      const upper = tag.toUpperCase();
      const res: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && (upper === '*' || n.tagName === upper)) {
          res.push(n);
        }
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

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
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
  (globalThis as any).Event = class MockEvent {
    type: string;
    bubbles: boolean;
    constructor(type: string, opts?: { bubbles?: boolean }) {
      this.type = type;
      this.bubbles = Boolean(opts?.bubbles);
    }
  };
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
      if (n instanceof MockElement) {
        if (pred(n)) res.push(n);
      }
      n.childNodes.forEach(visit);
    };
    visit(root);
    return res;
  }

  async function clickElement(el: MockElement) {
    await act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true });
    });
  }

  const cleanup = () => {
    Object.assign(globalThis, saved);
  };

  return { document: doc, findElements, clickElement, cleanup };
}

describe('Phase 2C Batch 4C — Unified Lexical Contract in SurahDetailModal & SurahComparator', () => {
  test('1. analyzeSurahLexiconWithStandard respects all activeProfile.wordRules flags & tokenization strategies', () => {
    const baqarah = kufiCorpus.find(c => c.number === 2)!;

    const baselineRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      BASELINE_STANDARD_PROFILE,
      'L3'
    );
    const wawRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' }, 'waw'),
      'L3'
    );
    const cliticsRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ tokenizationStrategy: 'morphological_clitics' }, 'clitics'),
      'L3'
    );

    // Spelling words count stays constant regardless of tokenization strategy
    assert.strictEqual(baselineRes.totalSpellingWords, wawRes.totalSpellingWords);
    assert.strictEqual(baselineRes.totalSpellingWords, cliticsRes.totalSpellingWords);
    assert.strictEqual(baselineRes.totalAnalyticalUnits, baselineRes.totalSpellingWords);

    // Analytical units increase under both waw_conjunction & morphological_clitics vs whitespace
    assert.ok(wawRes.totalAnalyticalUnits > baselineRes.totalAnalyticalUnits);
    assert.ok(cliticsRes.totalAnalyticalUnits > baselineRes.totalAnalyticalUnits);
    assert.ok(cliticsRes.detachedPrefixesCount > 0);
    // Under waw_conjunction detached 'و' counts as lexical token; under clitics detached prefixes are skipped
    assert.strictEqual(wawRes.totalOriginalTokens, wawRes.totalAnalyticalUnits);
    assert.strictEqual(
      cliticsRes.totalOriginalTokens + cliticsRes.detachedPrefixesCount,
      cliticsRes.totalAnalyticalUnits
    );

    // Toggling stripDiacriticsInLexical=false keeps vocalized forms distinct -> larger V
    const diacriticsKeptRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ stripDiacriticsInLexical: false }, 'diac'),
      'L3'
    );
    assert.ok(diacriticsKeptRes.uniqueOriginalWords > baselineRes.uniqueOriginalWords);
    assert.ok(
      diacriticsKeptRes.topWords.some(item => /[\u064B-\u065F\u0670]/.test(item.word)),
      'Keeping diacritics in wordRules must preserve diacritics in lexical output'
    );

    // Toggling normalizeAlifsInLexical=false preserves ٱ instead of folding to ا
    const keepAlifsRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ normalizeAlifsInLexical: false }, 'alif'),
      'L3'
    );
    assert.ok(
      keepAlifsRes.allFilteredWords?.some(w => w.word.includes('ٱ')),
      'normalizeAlifsInLexical=false must preserve Alef Wasla ٱ in lexical tokens'
    );
    assert.ok(
      !baselineRes.allFilteredWords?.some(w => w.word.includes('ٱ')),
      'Baseline normalizeAlifsInLexical=true must fold Alef Wasla ٱ to ا'
    );

    // Toggling normalizeTaaMarbutaToHaaInLexical=true merges ة -> ه even when local option is false
    const taaToHaaRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ normalizeTaaMarbutaToHaaInLexical: true }, 'taa'),
      'L3'
    );
    assert.strictEqual(taaToHaaRes.effectiveOptions.normalizeTaaMarbuta, true);
    assert.ok(taaToHaaRes.uniqueOriginalWords <= baselineRes.uniqueOriginalWords);
    assert.ok(!taaToHaaRes.allFilteredWords?.some(w => w.word.includes('ة')));

    // Toggling preserveStandaloneHamzaInLexical=false drops ء
    const dropHamzaRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      makeProfileWithRules({ preserveStandaloneHamzaInLexical: false }, 'hamza'),
      'L3'
    );
    assert.ok(!dropHamzaRes.allFilteredWords?.some(w => w.word.includes('ء')));
  });

  test('2. L3 vs L5 normalization & lemmatizationEnabled=false clamping work identically', () => {
    const baqarah = kufiCorpus.find(c => c.number === 2)!;

    const l3Res = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      BASELINE_STANDARD_PROFILE,
      'L3'
    );
    const l5Res = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      BASELINE_STANDARD_PROFILE,
      'L5'
    );
    assert.strictEqual(l3Res.effectiveNormLevel, 'L3');
    assert.strictEqual(l5Res.effectiveNormLevel, 'L5');
    assert.ok(
      l5Res.uniqueOriginalWords < l3Res.uniqueOriginalWords,
      'L5 canonical normalization should unify closed-class variants and reduce V'
    );

    // If activeProfile disables lemmatizationEnabled, requesting L5 clamps to L3
    const noLemmaProfile = makeProfileWithRules({ lemmatizationEnabled: false }, 'nolemma');
    const clampedRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      DEFAULT_LEXICAL_OPTIONS,
      noLemmaProfile,
      'L5'
    );
    assert.strictEqual(clampedRes.effectiveNormLevel, 'L3');
    assert.strictEqual(clampedRes.uniqueOriginalWords, l3Res.uniqueOriginalWords);
    assert.strictEqual(clampedRes.rawTTR, l3Res.rawTTR);
  });

  test('3. N, V, TTR, Guiraud, and Herdan remain strictly paired in raw mode vs filtered mode', () => {
    const baqarah = kufiCorpus.find(c => c.number === 2)!;
    const filteredStopwordsOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      excludeConjunctions: true,
      excludeParticles: true,
      ttrCalculationMode: 'raw',
    };

    const rawModeRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      filteredStopwordsOpts,
      BASELINE_STANDARD_PROFILE,
      'L3'
    );
    assert.ok(rawModeRes.excludedTokensCount > 0);
    assert.ok(rawModeRes.totalFilteredTokens < rawModeRes.totalOriginalTokens);
    assert.strictEqual(rawModeRes.displayTotalTokens, rawModeRes.totalOriginalTokens);
    assert.strictEqual(rawModeRes.displayUniqueWords, rawModeRes.uniqueOriginalWords);
    assert.strictEqual(rawModeRes.activeTTR, rawModeRes.rawTTR);
    assert.strictEqual(
      rawModeRes.activeTTR,
      Number(((rawModeRes.displayUniqueWords / rawModeRes.displayTotalTokens) * 100).toFixed(2))
    );
    assert.strictEqual(
      rawModeRes.guiraudIndex,
      Number((rawModeRes.displayUniqueWords / Math.sqrt(rawModeRes.displayTotalTokens)).toFixed(2))
    );
    assert.strictEqual(
      rawModeRes.herdanC,
      Number((Math.log(rawModeRes.displayUniqueWords) / Math.log(rawModeRes.displayTotalTokens)).toFixed(3))
    );

    // TopWords percentage uses filtered denominator
    const top0 = rawModeRes.topWords[0];
    assert.strictEqual(
      top0.percentage,
      Number(((top0.count / rawModeRes.totalFilteredTokens) * 100).toFixed(2))
    );

    // Switch to filtered mode -> (N, V, TTR, Guiraud, Herdan) switch together to filtered set
    const filteredModeRes = analyzeSurahLexiconWithStandard(
      2,
      baqarah,
      { ...filteredStopwordsOpts, ttrCalculationMode: 'filtered' },
      BASELINE_STANDARD_PROFILE,
      'L3'
    );
    assert.strictEqual(filteredModeRes.displayTotalTokens, filteredModeRes.totalFilteredTokens);
    assert.strictEqual(filteredModeRes.displayUniqueWords, filteredModeRes.uniqueFilteredWords);
    assert.strictEqual(filteredModeRes.activeTTR, filteredModeRes.filteredTTR);
    assert.strictEqual(
      filteredModeRes.activeTTR,
      Number(
        ((filteredModeRes.displayUniqueWords / filteredModeRes.displayTotalTokens) * 100).toFixed(2)
      )
    );
    assert.strictEqual(
      filteredModeRes.guiraudIndex,
      Number(
        (
          filteredModeRes.displayUniqueWords / Math.sqrt(filteredModeRes.displayTotalTokens)
        ).toFixed(2)
      )
    );
  });

  test('4. Mutating wordRules with fixed profile.id changes signature & invalidates memo cleanly', () => {
    const fatihah = kufiCorpus.find(c => c.number === 1)!;
    const p1 = makeProfileWithRules({ tokenizationStrategy: 'whitespace' }, 'same_id');
    const p2 = makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' }, 'same_id');

    assert.strictEqual(p1.id, p2.id);
    const sig1 = getStandardLexicalRulesSignature(p1, 'L3', DEFAULT_LEXICAL_OPTIONS);
    const sig2 = getStandardLexicalRulesSignature(p2, 'L3', DEFAULT_LEXICAL_OPTIONS);
    assert.notStrictEqual(sig1, sig2);

    const r1 = analyzeSurahLexiconWithStandard(1, fatihah, DEFAULT_LEXICAL_OPTIONS, p1, 'L3');
    const r2 = analyzeSurahLexiconWithStandard(1, fatihah, DEFAULT_LEXICAL_OPTIONS, p2, 'L3');
    assert.notStrictEqual(r1.rulesSignature, r2.rulesSignature);
    assert.ok(r2.totalAnalyticalUnits > r1.totalAnalyticalUnits);
  });

  test('5. Shared vocabulary in SurahComparator uses the unified standard-aware results consistently', () => {
    const s1 = kufiSurahs.find(s => s.number === 1)!;
    const s112 = kufiSurahs.find(s => s.number === 112)!;
    const c1 = kufiCorpus.find(c => c.number === 1)!;
    const c112 = kufiCorpus.find(c => c.number === 112)!;

    const cliticsProfile = makeProfileWithRules(
      { tokenizationStrategy: 'morphological_clitics' },
      'shared'
    );
    const r1 = analyzeSurahLexiconWithStandard(1, c1, DEFAULT_LEXICAL_OPTIONS, cliticsProfile, 'L5');
    const r112 = analyzeSurahLexiconWithStandard(112, c112, DEFAULT_LEXICAL_OPTIONS, cliticsProfile, 'L5');

    const shared = computeSharedVocabulary([r1, r112], [s1, s112], 8);
    assert.ok(shared.some(item => item.word === 'الله'), 'الله must appear in shared vocabulary across Fatihah and Ikhlas');
  });

  test('6. SurahDetailModal & SurahComparator UI render L3/L5 controls, react live to wordRules mutations, and stay 100% consistent', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    const fatihahSurah = kufiSurahs.find(s => s.number === 1)!;
    const fatihahCorpus = kufiCorpus.find(c => c.number === 1)!;
    const expectedBaselineRaw = analyzeSurahLexiconWithStandard(
      1,
      fatihahCorpus,
      DEFAULT_LEXICAL_OPTIONS,
      BASELINE_STANDARD_PROFILE,
      'L3'
    );

    try {
      // --- Part A: Mount SurahDetailModal and open Words tab ---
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
                  ToolGuideProvider,
                  null,
                  React.createElement(
                    OverlayProvider,
                    null,
                    React.createElement(SurahDetailModal, {
                      surah: fatihahSurah,
                      allSurahs: kufiSurahs,
                      onSelectSurah: () => {},
                      onCompareWith: () => {},
                      onClose: () => {},
                    })
                  )
                )
              )
            )
          )
        );
      });

      const wordsTabBtn = env.findElements(
        container,
        el => el.id === 'modal-tab-words'
      )[0];
      assert.ok(wordsTabBtn, 'SurahDetailModal must render words tab button');
      await env.clickElement(wordsTabBtn);

      // Must NOT contain root label or misleading TTR الخام السطحي
      const detailTextInitial = container.textContent;
      assert.ok(!detailTextInitial.includes('الجذر المجرد'), 'Must not contain الجذر المجرد');
      assert.ok(!detailTextInitial.includes('TTR الخام السطحي'), 'Must not contain TTR الخام السطحي');
      assert.ok(detailTextInitial.includes('الكلمة / الوحدة المعجمية'), 'Must show non-root lexical header');
      assert.ok(detailTextInitial.includes(`${expectedBaselineRaw.activeTTR}%`), 'Detail modal must show baseline TTR');

      // Expand LexicalFilterControlPanel & verify L3/L5 controls exist in SurahDetailModal!
      const toggleBtn = env.findElements(
        container,
        el => el.id === 'toggle-lexical-panel-btn'
      )[0];
      assert.ok(toggleBtn, 'LexicalFilterControlPanel toggle must exist in SurahDetailModal');
      await env.clickElement(toggleBtn);

      assert.ok(
        container.textContent.includes('مستوى التطبيع المعجمي النشط'),
        'SurahDetailModal must pass normalizationLevel props so L3/L5 controls appear'
      );

      // Apply Stopwords exclusion while staying in 'raw' mode -> N & V MUST stay paired with raw TTR
      const excludePresetBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إقصاء الجر والعطف والأدوات')
      )[0];
      assert.ok(excludePresetBtn);
      await env.clickElement(excludePresetBtn);

      assert.ok(
        container.textContent.includes(`${expectedBaselineRaw.activeTTR}%`),
        'In raw TTR mode, TTR remains paired with N_raw and V_raw'
      );
      assert.ok(
        container.textContent.includes(String(expectedBaselineRaw.totalOriginalTokens)),
        'In raw TTR mode, displayed N must equal N_raw (not N_filtered)'
      );

      // Mutate wordRules via LexicalFilterControlPanel inside SurahDetailModal ('فصل الواو المتصلة')
      const wawBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('فصل الواو المتصلة')
      )[0];
      assert.ok(wawBtn);
      await env.clickElement(wawBtn);

      const expectedWawProfile = makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' });
      const expectedWawRes = analyzeSurahLexiconWithStandard(
        1,
        fatihahCorpus,
        {
          ...DEFAULT_LEXICAL_OPTIONS,
          excludePrepositions: true,
          excludeConjunctions: true,
          excludeParticles: true,
        },
        expectedWawProfile,
        'L3'
      );
      assert.ok(
        container.textContent.includes(`${expectedWawRes.activeTTR}%`),
        'SurahDetailModal must immediately recalculate TTR when wordRules mutates'
      );

      await act(async () => {
        root.unmount();
      });

      // --- Part B: Mount SurahComparator (inherits mutated activeProfile from localStorage) ---
      const root2 = createRoot(container);
      await act(async () => {
        root2.render(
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
                  ToolGuideProvider,
                  null,
                  React.createElement(
                    OverlayProvider,
                    null,
                    React.createElement(SurahComparator, {
                      surahs: kufiSurahs,
                      letterStats: kufiLetterStats,
                      initialSurahIds: [1, 112],
                      onSelectSurah: () => {},
                    })
                  )
                )
              )
            )
          )
        );
      });

      // Switch to Words view in SurahComparator
      const compWordsBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('الألفاظ والمعجم المشترك')
      )[0];
      assert.ok(compWordsBtn, 'SurahComparator must have words view tab');
      await env.clickElement(compWordsBtn);

      const compText = container.textContent;
      assert.ok(
        !compText.includes('ولا يفصل واو العطف أو السوابق كوحدات مستقلة هنا'),
        'SurahComparator must NOT display outdated warning claiming it ignores tokenizationStrategy'
      );

      const expectedComparatorWawFatihah = analyzeSurahLexiconWithStandard(
        1,
        fatihahCorpus,
        DEFAULT_LEXICAL_OPTIONS,
        expectedWawProfile,
        'L3'
      );
      assert.ok(
        compText.includes(`${expectedComparatorWawFatihah.activeTTR}%`),
        'SurahComparator must apply activeProfile.wordRules (waw_conjunction) identically to SurahDetailModal'
      );
      assert.ok(
        compText.includes(`N=${expectedComparatorWawFatihah.displayTotalTokens} · V=${expectedComparatorWawFatihah.displayUniqueWords}`),
        'SurahComparator must display matched (N, V) beside TTR'
      );

      // Open filter drawer in SurahComparator and verify L3/L5 switch renders inside LabDrawer!
      const openDrawerBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('تعديل فلاتر المفردات')
      )[0];
      assert.ok(openDrawerBtn);
      await env.clickElement(openDrawerBtn);

      assert.ok(
        env.document.body.textContent.includes('مستوى التطبيع المعجمي النشط'),
        'SurahComparator LabDrawer must render L3/L5 controls in LexicalFilterControlPanel'
      );

      await act(async () => {
        root2.unmount();
      });
    } finally {
      env.cleanup();
    }
  });

  test('7. Source audit: zero root-grouping labels remain in Batch 4C target files', () => {
    const files = [
      'src/components/LexicalFilterControlPanel.tsx',
      'src/components/SurahDetailModal.tsx',
      'src/components/SurahComparator.tsx',
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      assert.ok(!content.includes('الجذر المجرد'), `${rel} must not contain الجذر المجرد`);
      assert.ok(!content.includes('التجذير'), `${rel} must not contain التجذير`);
      assert.ok(!content.includes('TTR الخام السطحي'), `${rel} must not contain TTR الخام السطحي`);
    }
  });

  test('8. Resolve effective options & norm level helpers contract check', () => {
    const taaProfile = makeProfileWithRules({
      normalizeTaaMarbutaToHaaInLexical: true,
      lemmatizationEnabled: false,
    });
    const effOpts = resolveEffectiveLexicalOptionsForProfile(DEFAULT_LEXICAL_OPTIONS, taaProfile);
    assert.strictEqual(effOpts.normalizeTaaMarbuta, true);
    assert.strictEqual(effOpts.normalizeAlef, false);
    assert.strictEqual(resolveEffectiveNormalizationLevel('L5', taaProfile), 'L3');
  });
});
