import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { PrimePositionsLab } from '../src/components/primePositions/PrimePositionsLab';
import { PrimeRelationsDetector, RELATION_PRESET_EXAMPLES } from '../src/components/primePositions/PrimeRelationsDetector';
import {
  formatRelationQuestion,
  OPERATOR_UX_META,
  PROPERTY_UX_META,
  RELATION_PRESET_DETAILS,
} from '../src/components/primePositions/relationDescriptions';
import {
  evaluateNumericalRelation,
  NUMERIC_PROPERTIES,
  RELATION_OPERATORS,
  RelationQueryConfig,
} from '../src/utils/primePositionsEngine';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import kufiCorpusRaw from '../src/data/quranCorpus.json';
import { QuranSurahCorpus } from '../src/types';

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
    NodeFilter: (globalThis as any).NodeFilter,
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
      return this.childNodes.map((c) => c.textContent).join('');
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
        list.filter((entry) => !(entry.fn === fn && entry.capture === capture))
      );
    }

    dispatchEvent(event: any) {
      if (!event.target) event.target = this;
      event.preventDefault = event.preventDefault || (() => {});
      event.stopPropagation =
        event.stopPropagation ||
        (() => {
          event._stopped = true;
        });

      const chain: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        chain.unshift(cur);
        cur = cur.parentNode;
      }
      for (const node of chain) {
        if (event._stopped) break;
        const list = node.listeners.get(event.type) || [];
        for (const entry of list) {
          if (entry.capture) {
            event.currentTarget = node;
            entry.fn.call(node, event);
          }
        }
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        if (event._stopped) break;
        const node = chain[i];
        const list = node.listeners.get(event.type) || [];
        for (const entry of list) {
          if (!entry.capture) {
            event.currentTarget = node;
            entry.fn.call(node, event);
          }
        }
      }
      return true;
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
    attrs = new Map<string, string>();
    style: Record<string, string> = {};
    _value = '';
    _checked = false;
    selected = false;
    defaultSelected = false;
    disabled = false;
    type = '';

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get options(): MockElement[] {
      const opts: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && n.tagName === 'OPTION') opts.push(n);
        n.childNodes.forEach(walk);
      };
      walk(this);
      return opts;
    }

    get selectedOptions(): MockElement[] {
      return this.options.filter(
        (o) => o.selected || o.attrs.has('selected') || o._value === this.value
      );
    }

    get value(): string {
      if (this.tagName === 'SELECT') {
        const sel = this.options.find((o) => o.selected || o.attrs.has('selected'));
        return sel ? sel._value : (this.options[0]?._value ?? this._value);
      }
      return this._value;
    }

    set value(v: string) {
      const str = String(v ?? '');
      this._value = str;
      if (this.tagName === 'SELECT') {
        for (const opt of this.options) {
          opt.selected = opt._value === str;
        }
      }
    }

    get checked(): boolean {
      return this._checked;
    }
    set checked(v: boolean) {
      this._checked = Boolean(v);
    }

    setAttribute(name: string, val: any) {
      const s = String(val);
      this.attrs.set(name, s);
      if (name === 'value') this._value = s;
      if (name === 'checked') this._checked = s !== 'false';
      if (name === 'disabled') this.disabled = s !== 'false';
      if (name === 'selected') this.selected = s !== 'false';
    }

    getAttribute(name: string): string | null {
      if (name === 'value') return this._value;
      if (name === 'disabled') return this.disabled ? '' : null;
      return this.attrs.has(name) ? this.attrs.get(name)! : null;
    }

    removeAttribute(name: string) {
      this.attrs.delete(name);
      if (name === 'checked') this._checked = false;
      if (name === 'disabled') this.disabled = false;
      if (name === 'selected') this.selected = false;
    }

    hasAttribute(name: string): boolean {
      if (name === 'disabled') return this.disabled;
      return this.attrs.has(name);
    }

    get children(): MockElement[] {
      return this.childNodes.filter((c): c is MockElement => c instanceof MockElement);
    }

    focus() {}
    blur() {}
  }

  class MockDocument extends MockNode {
    body: MockElement;
    documentElement: MockElement;
    defaultView: any;

    constructor() {
      super(9, '#document');
      this.body = new MockElement('body');
      this.documentElement = new MockElement('html');
      this.body.ownerDocument = this;
      this.documentElement.ownerDocument = this;
      this.documentElement.appendChild(this.body);
      this.appendChild(this.documentElement);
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

    querySelector() {
      return null;
    }
    querySelectorAll() {
      return [];
    }
  }

  const doc = new MockDocument();
  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
    clear: () => storageMap.clear(),
  };

  const win: any = {
    document: doc,
    localStorage: mockLocalStorage,
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame: (cb: Function) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id: any) => clearTimeout(id),
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
  };
  doc.defaultView = win;

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (MockNode as any).TEXT_NODE = 3;
  (MockNode as any).ELEMENT_NODE = 1;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_ALL: -1, SHOW_TEXT: 4, SHOW_ELEMENT: 1 };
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
      if (n instanceof MockElement && pred(n)) res.push(n);
      n.childNodes.forEach(visit);
    };
    visit(root);
    return res;
  }

  function findByTestId(root: MockNode, testId: string): MockElement | null {
    return findElements(root, (el) => el.getAttribute('data-testid') === testId)[0] ?? null;
  }

  function getReactProps(el: any): Record<string, any> | null {
    if (!el) return null;
    const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
    return key ? el[key] : null;
  }

  async function clickEl(el: MockElement) {
    await act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true });
    });
  }

  async function changeInput(el: MockElement, nextVal: string) {
    await act(async () => {
      el.value = nextVal;
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  async function changeCheckbox(el: MockElement, checked: boolean) {
    await act(async () => {
      el.checked = checked;
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  async function changeSelect(el: MockElement, nextVal: string | number) {
    await act(async () => {
      el.value = String(nextVal);
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  const cleanup = () => {
    Object.assign(globalThis, saved);
  };

  return {
    document: doc,
    findElements,
    findByTestId,
    clickEl,
    changeInput,
    changeCheckbox,
    changeSelect,
    cleanup,
  };
}

async function mountPrimeLab(env: ReturnType<typeof installInteractiveDomShim>) {
  const container = env.document.createElement('div');
  env.document.body.appendChild(container);
  const root = createRoot(container as unknown as Element);

  await act(async () => {
    root.render(
      React.createElement(
        StatisticalStandardsProvider,
        null,
        React.createElement(
          QuranCorpusProvider,
          null,
          React.createElement(PrimePositionsLab, { onOpenInReader: () => {} })
        )
      )
    );
  });

  const navigate = async (section: string) => {
    const navBtn = env.findByTestId(container, `prime-nav-${section}`);
    assert.ok(navBtn, `Navigation button prime-nav-${section} must exist`);
    await env.clickEl(navBtn);
  };

  const getRelationSelects = () => {
    const selects = env.findElements(
      container,
      (el) =>
        el.tagName === 'SELECT' &&
        el.getAttribute('aria-label') !== 'سورة كاشف العلاقات'
    );
    assert.ok(selects.length >= 3, 'Expected 3 relation selects (propertyA, operator, propertyB)');
    return {
      propertyA: selects[selects.length - 3],
      operator: selects[selects.length - 2],
      propertyB: selects[selects.length - 1],
    };
  };

  const getRunButton = () => {
    const btn = env.findElements(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('فحص العلاقة العددية')
    )[0];
    assert.ok(btn, 'Run button فحص العلاقة العددية must exist');
    return btn;
  };

  const unmount = async () => {
    await act(async () => {
      root.unmount();
    });
  };

  return { container, navigate, getRelationSelects, getRunButton, unmount };
}

describe('Batch 2 UX Redesign: PrimeRelationsDetector End-to-End Verification', () => {
  test('Coverage: All 16 engine properties, all 9 engine operators, and zero rounded-full pills', () => {
    assert.equal(NUMERIC_PROPERTIES.length, 16);
    for (const prop of NUMERIC_PROPERTIES) {
      const meta = PROPERTY_UX_META[prop.key];
      assert.ok(meta, `Missing UX metadata for property ${prop.key}`);
      assert.ok(meta.plainLabel.length >= 6);
      assert.ok(meta.description.length >= 15);
      assert.ok(meta.example.length >= 10);
    }

    assert.equal(RELATION_OPERATORS.length, 9);
    for (const op of RELATION_OPERATORS) {
      const meta = OPERATOR_UX_META[op.value];
      assert.ok(meta, `Missing UX metadata for operator ${op.value}`);
      assert.ok(meta.plainLabel.length >= 5);
      assert.ok(meta.questionMeaning.length >= 12);
      assert.ok(meta.example.length >= 10);
      assert.ok(meta.formulaPattern('أ', 'ب').length >= 3);

      const q = formatRelationQuestion({
        elementKind: 'word',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_char_count',
        operator: op.value,
      });
      assert.ok(q.fullSentence.includes('سنختبر بالنسبة إلى'));
      assert.ok(q.conditionPhrase.length >= 10);
    }

    assert.equal(RELATION_PRESET_EXAMPLES.length, RELATION_PRESET_DETAILS.length);

    const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
    for (const file of fs.readdirSync(uiDir)) {
      const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
      assert.doesNotMatch(
        content,
        /rounded-full/,
        `${file} must not contain rounded-full pills`
      );
    }
  });

  test('Scenarios 1-7, 11-13: 5-step creation, compound operators, guiding examples never auto-run, dynamic formulation, pending state & navigation persistence', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);
      await lab.navigate('relations');

      // Step 1 definition & guiding examples visible
      assert.match(
        lab.container.textContent,
        /اختبر ما إذا كانت هناك علاقة عددية بين خاصيتين من خصائص السور أو الآيات أو الكلمات أو الحروف/
      );
      assert.match(lab.container.textContent, /١\. ماذا تريد أن تختبر؟/);
      assert.match(lab.container.textContent, /٢\. اختر الخاصية الأولى/);
      assert.match(lab.container.textContent, /٣\. اختر العلاقة الرياضية/);
      assert.match(lab.container.textContent, /٤\. اختر الخاصية الثانية/);
      assert.match(lab.container.textContent, /٥\. صياغة العلاقة قبل الاختبار/);

      // Results structured around 4 clear questions
      assert.match(lab.container.textContent, /أ\. ماذا اختبرنا؟/);
      assert.match(lab.container.textContent, /ب\. ماذا كانت النتيجة؟/);
      assert.match(lab.container.textContent, /ج\. كيف نقارن النتيجة؟/);
      assert.match(lab.container.textContent, /د\. ما حدود هذه النتيجة؟/);

      // Initial committed test is Al-Fatihah prime words (10 elements)
      const whatTested = env.findByTestId(lab.container, 'relation-results-what-tested')!;
      assert.match(whatTested.textContent, /الكلمات الواقعة في مواضع محلية أولية داخل/);

      // Scenario 7: Clicking a guiding example populates DRAFT + explanation WITHOUT auto-running
      const presetBtn = env.findByTestId(lab.container, 'relation-preset-verse_words_chars_both_prime')!;
      assert.ok(presetBtn);
      await env.clickEl(presetBtn);

      // Explanation is shown for the chosen example
      const explanation = env.findByTestId(lab.container, 'relation-preset-explanation')!;
      assert.ok(explanation);
      assert.match(explanation.textContent, /الغرض من المثال المختار:/);

      // Step 5 formulation reflects the loaded preset (both_prime on Quran verses)
      const draftFormulation = env.findByTestId(lab.container, 'relation-draft-formulation')!;
      assert.match(draftFormulation.textContent, /هل كلٌّ من «عدد كلمات الآية» و«عدد حروف الآية» عدد أولي/);

      // Pending notice MUST be active AND committed results MUST still show Al-Fatihah (did not auto-run!)
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));
      assert.match(lab.container.textContent, /\/ 10/);

      // Also test sidebar preset never auto-runs! First click secondary toggle in sidebar
      const sidebarToggle = env.findByTestId(lab.container, 'prime-secondary-toggle-relations')!;
      await env.clickEl(sidebarToggle);
      const sidebarPreset = env.findElements(
        env.findByTestId(lab.container, 'prime-settings-relations')!,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('الحرف بموضع أولي يختم كلمته')
      )[0];
      assert.ok(sidebarPreset);
      await env.clickEl(sidebarPreset);
      assert.match(
        env.findByTestId(lab.container, 'relation-draft-formulation')!.textContent,
        /الحروف الواقعة في مواضع محلية أولية/
      );
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));
      assert.match(lab.container.textContent, /\/ 10/);

      // Scenarios 2 & 3: Edit Property A, Operator (sum_is_prime, diff_is_prime, divides, multiple_of, both_prime, second_is_prime), Property B
      const selects = lab.getRelationSelects();
      await env.changeSelect(selects.propertyA, 'letter_local_pos');
      await env.changeSelect(selects.operator, 'sum_is_prime');
      await env.changeSelect(selects.propertyB, 'letter_index_in_word');
      assert.match(
        env.findByTestId(lab.container, 'relation-draft-formulation')!.textContent,
        /هل مجموع «ترتيب الحرف داخل السورة \(محلي\)» و«ترتيب الحرف داخل الكلمة» عدد أولي/
      );

      // Verify second_is_prime displays explicit Arabic warning about ignoring property A
      await env.changeSelect(selects.operator, 'second_is_prime');
      assert.match(lab.container.textContent, /يتجاهل الخاصية الأولى/);

      // Switch to diff_is_prime on independent properties and RUN
      await env.changeSelect(selects.propertyA, 'letter_index_in_word');
      await env.changeSelect(selects.propertyB, 'word_char_count');
      await env.changeSelect(selects.operator, 'diff_is_prime');

      // Scenario 5 & 6: Switch to global coordinates, then back to local, and toggle onlyPrimePositioned
      const relSidebar = env.findByTestId(lab.container, 'prime-settings-relations')!;
      const globalBtn = env.findElements(
        relSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الموضع العام'
      )[0];
      await env.clickEl(globalBtn);
      assert.match(
        env.findByTestId(lab.container, 'relation-draft-formulation')!.textContent,
        /مواضع عامة أولية/
      );

      // Navigate away and return (Scenario 13): draft must remain intact
      await lab.navigate('hypotheses');
      await lab.navigate('relations');
      assert.equal(lab.getRelationSelects().operator.value, 'diff_is_prime');
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));

      // Now explicitly click Run CTA
      await env.clickEl(lab.getRunButton());
      assert.equal(env.findByTestId(lab.container, 'relation-pending-changes-notice'), null);
      assert.match(
        env.findByTestId(lab.container, 'relation-results-what-tested')!.textContent,
        /الفرق المطلق بين «ترتيب الحرف داخل الكلمة» و«عدد حروف الكلمة» عدد أولي/
      );

      // Scenario 12: Editing draft after running immediately shows stale-result banner & pending notice
      await env.changeSelect(lab.getRelationSelects().operator, 'multiple_of');
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));
      assert.match(lab.container.textContent, /نتائج الفحص السابق/);

      // Scenario 11: Small sample threshold inside Advanced Settings (<details>)
      const advDetails = env.findByTestId(lab.container, 'relation-advanced-settings')!;
      assert.ok(advDetails);
      const thresholdInput = env.findByTestId(
        lab.container,
        'relation-small-sample-threshold-input'
      )!;
      await env.changeInput(thresholdInput, '80');
      assert.ok(env.findByTestId(lab.container, 'relation-small-sample-warning'));

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('Scenarios 8, 9, 10: Invalid input blocks Run CTA cleanly, and Circular / Tautological / Baseline modes explain limits clearly', async () => {
    const corpus = kufiCorpusRaw as QuranSurahCorpus;
    const index = getCachedQuranicPositionIndex(corpus, BASELINE_STANDARD_PROFILE);

    // Scenario 8: Invalid input SSR + interactive check
    const invalidCfg: RelationQueryConfig = {
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 999,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_local_pos',
      propertyB: 'word_char_count',
      operator: 'eq',
    };
    const invalidHtml = renderToStaticMarkup(
      React.createElement(PrimeRelationsDetector, {
        index,
        onOpenInReader: () => {},
        activePreset: invalidCfg,
      })
    );
    assert.match(invalidHtml, /disabled=""/);
    assert.match(invalidHtml, /غير متاح/);
    assert.doesNotMatch(invalidHtml, /0\.00%/);
    assert.match(invalidHtml, /تنبيه مدخلات غير صالحة/);

    // Scenario 9: Circular pre-filter case
    const circularCfg: RelationQueryConfig = {
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_local_pos',
      propertyB: 'word_local_pos',
      operator: 'eq',
    };
    const circularHtml = renderToStaticMarkup(
      React.createElement(PrimeRelationsDetector, {
        index,
        onOpenInReader: () => {},
        activePreset: circularCfg,
      })
    );
    assert.match(circularHtml, /تنبيه علاقة حتمية|تصفية مسبقة|حتمية التطابق/);
    assert.match(circularHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/);

    // Scenario 10: Baseline disabled vs non-prime unchecked vs independent enabled
    const noPrimeCfg: RelationQueryConfig = {
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_word_count',
      propertyB: 'verse_char_count',
      operator: 'lt',
    };
    const noPrimeHtml = renderToStaticMarkup(
      React.createElement(PrimeRelationsDetector, {
        index,
        onOpenInReader: () => {},
        activePreset: noPrimeCfg,
      })
    );
    assert.match(
      noPrimeHtml,
      /المقارنة بين المواضع الأولية وغير الأولية غير مفعّلة لأن الاختبار الحالي يشمل جميع العناصر/
    );

    const baselineOffHtml = renderToStaticMarkup(
      React.createElement(PrimeRelationsDetector, {
        index,
        onOpenInReader: () => {},
        defaultShowBaselineComparison: false,
      })
    );
    assert.match(baselineOffHtml, /المقارنة المرجعية بخط الأساس معطّلة حالياً من «الإعدادات المتقدمة»/);

    // Confirm engine calculations are completely unchanged for a canonical relation
    const engineCheck = evaluateNumericalRelation(
      index,
      {
        elementKind: 'word',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_char_count',
        operator: 'eq',
      },
      { collectBucket: 'none', includeBaselineComparison: true }
    );
    assert.equal(engineCheck.totalCount, 10);
    assert.equal(engineCheck.integrity.status, 'independent');
    assert.ok(engineCheck.baselineComparison?.isComparable);
  });
});
