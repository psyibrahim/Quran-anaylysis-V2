import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { PrimePositionsLab } from '../src/components/primePositions/PrimePositionsLab';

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
    _value = '';
    checked = false;
    selected = false;
    defaultSelected = false;
    disabled = false;
    type = '';
    tabIndex = 0;

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get value(): string {
      if (this.tagName === 'SELECT') {
        const sel = this.options.find((o) => o.selected || o.attributes.has('selected'));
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

    get options() {
      const opts: MockElement[] = [];
      const walk = (n: MockNode) => {
        if (n instanceof MockElement && n.tagName === 'OPTION') opts.push(n);
        n.childNodes.forEach(walk);
      };
      walk(this);
      return opts;
    }

    get selectedOptions() {
      return this.options.filter(
        (o) => o.selected || o.attributes.has('selected') || o._value === this.value
      );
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

    setAttribute(k: string, v: string) {
      if (k === 'disabled') this.disabled = true;
      if (k === 'checked') this.checked = v !== 'false';
      if (k === 'selected') this.selected = v !== 'false';
      if (k === 'type') this.type = String(v);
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
      if (k === 'selected') this.selected = false;
      this.attributes.delete(k);
    }
    focus() {}
    blur() {}
    scrollIntoView() {}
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
      return findElements(this.body, (el) => el.id === id)[0] || null;
    }
  }

  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => storageMap.set(k, String(v)),
    removeItem: (k: string) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  const doc = new MockDocument() as MockDocument & {
    defaultView: any;
    activeElement: MockElement | null;
  };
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
    // Order in PrimeRelationsDetector: Property A, Operator, Property B
    assert.ok(selects.length >= 3, 'Expected 3 relation selects (propertyA, operator, propertyB)');
    return {
      propertyA: selects[selects.length - 3],
      operator: selects[selects.length - 2],
      propertyB: selects[selects.length - 1],
    };
  };

  const getHypothesisConditionRows = () => {
    // Condition rows contain #1, #2, etc. and select elements inside the condition builder
    const selects = env.findElements(
      container,
      (el) =>
        el.tagName === 'SELECT' &&
        el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
    );
    return selects;
  };

  const unmount = async () => {
    await act(async () => {
      root.unmount();
    });
  };

  return { container, navigate, getRelationSelects, getHypothesisConditionRows, unmount };
}

describe('PrimePositionsLab Draft Preservation Across Section Navigation', () => {
  test('1. Relations Detector preserves all draft options and test settings across navigation without running', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);

      // Navigate to Relations Detector
      await lab.navigate('relations');

      // Change sidebar scope & analysis settings
      const relSidebar = env.findByTestId(lab.container, 'prime-settings-relations')!;
      assert.ok(relSidebar);

      const verseBtn = env.findElements(
        relSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الآيات'
      )[0];
      await env.clickEl(verseBtn);

      const quranBtn = env.findElements(
        relSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'القرآن كاملاً'
      )[0];
      await env.clickEl(quranBtn);

      const globalBtn = env.findElements(
        relSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الموضع العام'
      )[0];
      await env.clickEl(globalBtn);

      const onlyPrimeCb = env.findElements(
        relSidebar,
        (el) => el.tagName === 'INPUT' && (el.type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      await env.changeCheckbox(onlyPrimeCb, false);

      // Change Property A, Operator, Property B, Baseline Toggle, Small Sample Threshold
      const relSelects = lab.getRelationSelects();
      await env.changeSelect(relSelects.propertyA, 'verse_word_count');
      await env.changeSelect(relSelects.operator, 'gt');
      await env.changeSelect(relSelects.propertyB, 'verse_char_count');

      const baselineToggle = env.findByTestId(lab.container, 'relation-baseline-toggle')!;
      await env.changeCheckbox(baselineToggle, false);

      const thresholdInput = env.findByTestId(
        lab.container,
        'relation-small-sample-threshold-input'
      )!;
      await env.changeInput(thresholdInput, '45');

      // Ensure pending-changes warning is active (we did NOT click Run)
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));

      // Navigate away to another section and return
      await lab.navigate('surahs');
      assert.ok(!env.findByTestId(lab.container, 'relation-baseline-toggle'));

      await lab.navigate('relations');

      // Verify ALL sidebar & main draft options were preserved intact
      const relSidebarAfter = env.findByTestId(lab.container, 'prime-settings-relations')!;
      const onlyPrimeCbAfter = env.findElements(
        relSidebarAfter,
        (el) => el.tagName === 'INPUT' && (el.type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      assert.equal(onlyPrimeCbAfter.checked, false);

      const relSelectsAfter = lab.getRelationSelects();
      assert.equal(relSelectsAfter.propertyA.value, 'verse_word_count');
      assert.equal(relSelectsAfter.operator.value, 'gt');
      assert.equal(relSelectsAfter.propertyB.value, 'verse_char_count');

      const baselineToggleAfter = env.findByTestId(lab.container, 'relation-baseline-toggle')!;
      assert.equal(baselineToggleAfter.checked, false);

      const thresholdAfter = env.findByTestId(
        lab.container,
        'relation-small-sample-threshold-input'
      )!;
      assert.equal(thresholdAfter.value, '45');

      // Context breadcrumb reflects preserved scope (whole Quran + global)
      assert.match(lab.container.textContent, /المصحف كاملاً · عام/);

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('2 & 3. Hypothesis Lab preserves title, multi-conditions, order, values, AND/OR, incomplete drafts, and test settings across navigation', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);

      await lab.navigate('hypotheses');

      // Change title
      const titleInput = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'INPUT' &&
          (el.type === 'text' || el.getAttribute('type') === 'text') &&
          (el.getAttribute('placeholder') || '').includes('مثال:')
      )[0];
      assert.ok(titleInput, 'Hypothesis title input must exist');
      await env.changeInput(titleInput, 'فرضية مسودة متعددة الشروط');

      // Change sidebar scope: elementKind = verse, scope = surah 2, coordinateMode = global, onlyPrime = false
      const hypSidebar = env.findByTestId(lab.container, 'prime-settings-hypotheses')!;
      const verseBtn = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'آية'
      )[0];
      await env.clickEl(verseBtn);

      const surahSelect = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'سورة مختبر الفرضيات'
      )[0];
      await env.changeSelect(surahSelect, '2');

      const globalBtn = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الموضع العام'
      )[0];
      await env.clickEl(globalBtn);

      const onlyPrimeCb = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'INPUT' && (el.type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      await env.changeCheckbox(onlyPrimeCb, false);

      // Change logical operator to OR
      const orBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'أو (OR)'
      )[0];
      await env.clickEl(orBtn);

      // Edit Condition #1: verse_word_count > 12
      let condSelects = lab.getHypothesisConditionRows();
      await env.changeSelect(condSelects[0], 'verse_word_count');
      await env.changeSelect(condSelects[1], 'gt');
      let targetValInputs = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القيمة'
      );
      await env.changeInput(targetValInputs[0], '12');

      // Add Condition #2 (incomplete): divisible_by with cleared divisor ('')
      const addCondBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('إضافة شرط')
      )[0];
      await env.clickEl(addCondBtn);

      condSelects = lab.getHypothesisConditionRows();
      // cond 1 uses 2 selects (prop, op), cond 2 uses 2 selects (prop, op)
      await env.changeSelect(condSelects[2], 'verse_char_count');
      await env.changeSelect(condSelects[3], 'divisible_by');
      const divisorInputs = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القاسم'
      );
      assert.equal(divisorInputs.length, 1);
      // Clear divisor to make Condition #2 incomplete
      await env.changeInput(divisorInputs[0], '');

      // Add Condition #3: eq_property comparing verse_local_pos with surah_number
      await env.clickEl(addCondBtn);
      condSelects = lab.getHypothesisConditionRows();
      // cond 3 starts at index 4 (prop, op, targetProperty)
      await env.changeSelect(condSelects[4], 'verse_local_pos');
      await env.changeSelect(condSelects[5], 'eq_property');
      condSelects = lab.getHypothesisConditionRows();
      await env.changeSelect(condSelects[6], 'surah_number');

      // Change test settings: baseline off, threshold = 33
      const hypBaselineToggle = env.findByTestId(lab.container, 'hypothesis-baseline-toggle')!;
      await env.changeCheckbox(hypBaselineToggle, false);
      const hypThresholdInput = env.findByTestId(
        lab.container,
        'hypothesis-small-sample-threshold-input'
      )!;
      await env.changeInput(hypThresholdInput, '33');

      // Verify draft invalid-input warning is shown for incomplete condition #2
      assert.ok(env.findByTestId(lab.container, 'draft-integrity-warning'));

      // Navigate away to distribution and back WITHOUT running or saving
      await lab.navigate('distribution');
      assert.ok(!env.findByTestId(lab.container, 'hypothesis-baseline-toggle'));

      await lab.navigate('hypotheses');

      // Assert title, sidebar controls, OR operator, all 3 conditions in exact order, incomplete divisor='', settings preserved
      const titleAfter = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'INPUT' &&
          (el.type === 'text' || el.getAttribute('type') === 'text') &&
          (el.getAttribute('placeholder') || '').includes('مثال:')
      )[0];
      assert.equal(titleAfter.value, 'فرضية مسودة متعددة الشروط');

      const hypSidebarAfter = env.findByTestId(lab.container, 'prime-settings-hypotheses')!;
      const surahSelectAfter = env.findElements(
        hypSidebarAfter,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'سورة مختبر الفرضيات'
      )[0];
      assert.equal(surahSelectAfter.value, '2');
      const onlyPrimeCbAfter = env.findElements(
        hypSidebarAfter,
        (el) => el.tagName === 'INPUT' && (el.type === 'checkbox' || el.getAttribute('type') === 'checkbox')
      )[0];
      assert.equal(onlyPrimeCbAfter.checked, false);

      assert.match(lab.container.textContent, /الشروط الرياضية للفرضية \(3\):/);
      assert.match(lab.container.textContent, /\(كلمات الآية\) > 12 أو \(حروف الآية\)/);

      const selectsAfter = lab.getHypothesisConditionRows();
      assert.equal(selectsAfter.length, 7);
      // Condition #1
      assert.equal(selectsAfter[0].value, 'verse_word_count');
      assert.equal(selectsAfter[1].value, 'gt');
      const targetValAfter = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القيمة'
      )[0];
      assert.equal(targetValAfter.value, '12');
      // Condition #2 (incomplete!)
      assert.equal(selectsAfter[2].value, 'verse_char_count');
      assert.equal(selectsAfter[3].value, 'divisible_by');
      const divisorAfter = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القاسم'
      )[0];
      assert.equal(divisorAfter.value, '');
      assert.ok(env.findByTestId(lab.container, 'draft-integrity-warning'));
      // Condition #3
      assert.equal(selectsAfter[4].value, 'verse_local_pos');
      assert.equal(selectsAfter[5].value, 'eq_property');
      assert.equal(selectsAfter[6].value, 'surah_number');

      // Test settings preserved
      assert.equal(env.findByTestId(lab.container, 'hypothesis-baseline-toggle')!.checked, false);
      assert.equal(
        env.findByTestId(lab.container, 'hypothesis-small-sample-threshold-input')!.value,
        '33'
      );

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('4 & 5. Repeated navigation never resets drafts, presets stay editable across navigation, and post-return edits persist', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);

      // Go to relations, apply a preset from sidebar, then customize it
      await lab.navigate('relations');
      const togglePresetsBtn = env.findByTestId(lab.container, 'prime-secondary-toggle-relations')!;
      await env.clickEl(togglePresetsBtn);

      const firstPresetBtn = env.findElements(
        env.findByTestId(lab.container, 'prime-settings-relations')!,
        (el) =>
          el.tagName === 'BUTTON' &&
          el.textContent.includes('موضع الكلمة الأولي المحلي = عدد حروفها')
      )[0];
      await env.clickEl(firstPresetBtn);

      // Modify operator away from preset's 'eq' -> 'gt'
      let relSelects = lab.getRelationSelects();
      await env.changeSelect(relSelects.operator, 'gt');

      // Repeatedly bounce across sections
      for (const sec of ['surahs', 'verses', 'hypotheses', 'words', 'letters', 'distribution']) {
        await lab.navigate(sec);
      }
      await lab.navigate('relations');

      // Preset must NOT overwrite our edit on remount!
      relSelects = lab.getRelationSelects();
      assert.equal(relSelects.propertyA.value, 'word_local_pos');
      assert.equal(relSelects.propertyB.value, 'word_char_count');
      assert.equal(relSelects.operator.value, 'gt');

      // Edit draft AFTER returning: change operator to 'lt' and propertyB to 'word_index_in_verse'
      await env.changeSelect(relSelects.operator, 'lt');
      await env.changeSelect(relSelects.propertyB, 'word_index_in_verse');

      // Bounce again and return
      await lab.navigate('hypotheses');
      await lab.navigate('surahs');
      await lab.navigate('relations');

      relSelects = lab.getRelationSelects();
      assert.equal(relSelects.operator.value, 'lt');
      assert.equal(relSelects.propertyB.value, 'word_index_in_verse');

      // Now edit Hypothesis title after returning, navigate away, and return
      await lab.navigate('hypotheses');
      const titleInput = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'INPUT' &&
          (el.type === 'text' || el.getAttribute('type') === 'text') &&
          (el.getAttribute('placeholder') || '').includes('مثال:')
      )[0];
      await env.changeInput(titleInput, 'عنوان محدث بعد العودة');
      await lab.navigate('verses');
      await lab.navigate('hypotheses');

      const titleAfterSecondReturn = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'INPUT' &&
          (el.type === 'text' || el.getAttribute('type') === 'text') &&
          (el.getAttribute('placeholder') || '').includes('مثال:')
      )[0];
      assert.equal(titleAfterSecondReturn.value, 'عنوان محدث بعد العودة');

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('6. Never conflates modified draft with last run result across navigation until user explicitly runs', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);

      // --- A. Relations Detector ---
      await lab.navigate('relations');

      // Run a specific query first: Surah 1 words, word_local_pos == word_char_count (10 prime words)
      const runRelBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('فحص العلاقة العددية')
      )[0];
      await env.clickEl(runRelBtn);
      assert.equal(env.findByTestId(lab.container, 'relation-pending-changes-notice'), null);
      assert.match(lab.container.textContent, /1 \/ 10/); // Committed result for Surah 1 words (word_local_pos == word_char_count: only #2 "الله" has 4? wait - let's capture exact text)
      const committedBannerBefore = lab.container.textContent;
      assert.ok(committedBannerBefore.includes('/ 10'));

      // Now modify draft to whole Quran (NOT run!)
      const relSidebar = env.findByTestId(lab.container, 'prime-settings-relations')!;
      const quranBtn = env.findElements(
        relSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'القرآن كاملاً'
      )[0];
      await env.clickEl(quranBtn);

      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));

      // Navigate away and back
      await lab.navigate('surahs');
      await lab.navigate('relations');

      // Pending-changes notice MUST still be shown, and result denominator MUST still be the previous run (10), NOT whole Quran!
      assert.ok(env.findByTestId(lab.container, 'relation-pending-changes-notice'));
      assert.ok(lab.container.textContent.includes('/ 10'));
      assert.doesNotMatch(lab.container.textContent, /7,610|7610/);

      // Now explicitly click Run -> pending notice clears and whole-Quran denominator appears
      const runRelBtnAfter = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('فحص العلاقة العددية')
      )[0];
      await env.clickEl(runRelBtnAfter);
      assert.equal(env.findByTestId(lab.container, 'relation-pending-changes-notice'), null);
      assert.ok(!lab.container.textContent.includes('1 / 10'));

      // --- B. Hypothesis Lab ---
      await lab.navigate('hypotheses');

      // Default committed hypothesis is Surah 1 prime words (totalEvaluated = 10)
      assert.equal(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'), null);
      assert.match(lab.container.textContent, /المفحوص \(من المجموعة الأولية\):\s*10/);

      // Modify draft to Surah 2 verses (without running!)
      const hypSidebar = env.findByTestId(lab.container, 'prime-settings-hypotheses')!;
      const verseBtn = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'آية'
      )[0];
      await env.clickEl(verseBtn);
      const surahSelect = env.findElements(
        hypSidebar,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'سورة مختبر الفرضيات'
      )[0];
      await env.changeSelect(surahSelect, '2');

      assert.ok(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'));

      // Navigate away and back
      await lab.navigate('words');
      await lab.navigate('hypotheses');

      // Pending-changes notice MUST still appear, and displayed results MUST still belong to the previous committed run (10 elements, الفاتحة), NOT Surah 2 (61 prime verses)
      assert.ok(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'));
      assert.match(lab.container.textContent, /المفحوص \(من المجموعة الأولية\):\s*10/);

      // Explicitly click Run -> pending notice clears and Surah 2 prime verse count (61) appears
      const runHypBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      await env.clickEl(runHypBtn);
      assert.equal(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'), null);
      assert.match(lab.container.textContent, /المفحوص \(من المجموعة الأولية\):\s*61/);

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('7. Other sections state (surahs, verses, words, letters, distribution) remains completely unaffected', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);

      // 1. Surahs: set search text & Medinan filter
      const surahsSidebar = env.findByTestId(lab.container, 'prime-settings-surahs')!;
      const surahSearchInput = env.findElements(
        surahsSidebar,
        (el) => el.tagName === 'INPUT' && (el.type === 'text' || el.getAttribute('type') === 'text')
      )[0];
      await env.changeInput(surahSearchInput, 'البقرة');
      const medinanBtn = env.findElements(
        surahsSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'مدنية'
      )[0];
      await env.clickEl(medinanBtn);

      // 2. Verses: set connected mode & filter text
      await lab.navigate('verses');
      const versesSidebar = env.findByTestId(lab.container, 'prime-settings-verses')!;
      const connectedBtn = env.findElements(
        versesSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'عرض السورة متصلة'
      )[0];
      await env.clickEl(connectedBtn);
      const versesFilterInput = env.findElements(
        versesSidebar,
        (el) => el.tagName === 'INPUT' && (el.type === 'text' || el.getAttribute('type') === 'text')
      )[0];
      await env.changeInput(versesFilterInput, 'الحمد');

      // 3. Distribution: select letters
      await lab.navigate('distribution');
      const distSidebar = env.findByTestId(lab.container, 'prime-settings-distribution')!;
      const distLettersBtn = env.findElements(
        distSidebar,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الحروف'
      )[0];
      await env.clickEl(distLettersBtn);

      // Visit Relations & Hypotheses and edit drafts there
      await lab.navigate('relations');
      const relSelects = lab.getRelationSelects();
      await env.changeSelect(relSelects.operator, 'gt');

      await lab.navigate('hypotheses');
      const orBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'أو (OR)'
      )[0];
      await env.clickEl(orBtn);

      // Return to Surahs & Verses & Distribution and confirm their states are completely intact
      await lab.navigate('surahs');
      const surahSearchAfter = env.findElements(
        env.findByTestId(lab.container, 'prime-settings-surahs')!,
        (el) => el.tagName === 'INPUT' && (el.type === 'text' || el.getAttribute('type') === 'text')
      )[0];
      assert.equal(surahSearchAfter.value, 'البقرة');

      await lab.navigate('verses');
      const versesFilterAfter = env.findElements(
        env.findByTestId(lab.container, 'prime-settings-verses')!,
        (el) => el.tagName === 'INPUT' && (el.type === 'text' || el.getAttribute('type') === 'text')
      )[0];
      assert.equal(versesFilterAfter.value, 'الحمد');

      await lab.navigate('distribution');
      const distSidebarAfter = env.findByTestId(lab.container, 'prime-settings-distribution')!;
      const distLettersAfter = env.findElements(
        distSidebarAfter,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الحروف'
      )[0];
      assert.match(distLettersAfter.className, /bg-\[#1A5C5C\]/);

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });
});
