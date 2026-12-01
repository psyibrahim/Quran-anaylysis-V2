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
import { PrimeHypothesisLab } from '../src/components/primePositions/PrimeHypothesisLab';
import { PROPERTY_UX_META } from '../src/components/primePositions/relationDescriptions';
import {
  formatHypothesisNaturalPreview,
  HYPOTHESIS_OPERATOR_UX_META,
  HYPOTHESIS_PRESET_DETAILS,
  LOGICAL_OPERATOR_UX_META,
} from '../src/components/primePositions/hypothesisDescriptions';
import {
  assessHypothesisIntegrity,
  HYPOTHESIS_OPERATORS,
  HypothesisDefinition,
  NUMERIC_PROPERTIES,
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
      const list = this.listeners.get(type) ?? [];
      list.push({ fn, capture });
      this.listeners.set(type, list);
    }

    removeEventListener(type: string, fn: Function, options?: boolean | { capture?: boolean }) {
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
      const list = this.listeners.get(type);
      if (!list) return;
      this.listeners.set(
        type,
        list.filter((l) => l.fn !== fn || l.capture !== capture)
      );
    }

    dispatchEvent(event: any) {
      event.target = event.target ?? this;
      const pathNodes: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        pathNodes.unshift(cur);
        cur = cur.parentNode;
      }
      for (const node of pathNodes) {
        const listeners = node.listeners.get(event.type) ?? [];
        for (const l of [...listeners]) {
          if (l.capture) l.fn.call(node, event);
        }
      }
      for (let i = pathNodes.length - 1; i >= 0; i--) {
        const node = pathNodes[i];
        const listeners = node.listeners.get(event.type) ?? [];
        for (const l of [...listeners]) {
          if (!l.capture) l.fn.call(node, event);
        }
        if (!event.bubbles) break;
      }
      return true;
    }
  }

  class MockTextNode extends MockNode {
    constructor(data: string) {
      super(3, '#text');
      this.nodeValue = data;
    }
  }

  class MockComment extends MockNode {
    constructor(data: string) {
      super(8, '#comment');
      this.nodeValue = data;
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, string> = {};
    _value = '';
    _checked = false;
    selected = false;
    defaultSelected = false;
    type = '';
    disabled = false;
    className = '';
    id = '';
    htmlFor = '';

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
        (o) => o.selected || o.attributes.has('selected') || o._value === this.value
      );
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

    get checked(): boolean {
      return this._checked;
    }

    set checked(v: boolean) {
      this._checked = Boolean(v);
    }

    get namespaceURI() {
      return 'http://www.w3.org/1999/xhtml';
    }

    setAttribute(name: string, value: string) {
      const k = name.toLowerCase();
      const v = String(value);
      this.attributes.set(k, v);
      if (k === 'id') this.id = v;
      if (k === 'class') this.className = v;
      if (k === 'type') this.type = v;
      if (k === 'value') this._value = v;
      if (k === 'for') this.htmlFor = v;
      if (k === 'disabled') this.disabled = v !== 'false';
      if (k === 'checked') this._checked = v !== 'false';
      if (k === 'selected') this.selected = v !== 'false';
    }

    removeAttribute(name: string) {
      const k = name.toLowerCase();
      this.attributes.delete(k);
      if (k === 'id') this.id = '';
      if (k === 'class') this.className = '';
      if (k === 'disabled') this.disabled = false;
      if (k === 'checked') this._checked = false;
      if (k === 'selected') this.selected = false;
    }

    getAttribute(name: string) {
      const k = name.toLowerCase();
      if (k === 'value') return this._value;
      if (k === 'disabled') return this.disabled ? '' : null;
      return this.attributes.get(k) ?? null;
    }

    hasAttribute(name: string) {
      return this.attributes.has(name.toLowerCase());
    }

    focus() {
      if (this.ownerDocument) this.ownerDocument.activeElement = this;
    }

    scrollIntoView() {}
  }

  class MockDocument extends MockNode {
    body: MockElement;
    documentElement: MockElement;
    activeElement: MockElement | null = null;

    constructor() {
      super(9, '#document');
      this.documentElement = new MockElement('html');
      this.body = new MockElement('body');
      this.documentElement.ownerDocument = this;
      this.body.ownerDocument = this;
      this.documentElement.appendChild(this.body);
      this.appendChild(this.documentElement);
    }

    createElement(tag: string) {
      const el = new MockElement(tag);
      el.ownerDocument = this;
      return el;
    }

    createElementNS(_ns: string, tag: string) {
      const el = new MockElement(tag);
      el.ownerDocument = this;
      return el;
    }

    createTextNode(text: string) {
      const n = new MockTextNode(text);
      n.ownerDocument = this;
      return n;
    }

    createComment(text: string) {
      const n = new MockComment(text);
      n.ownerDocument = this;
      return n;
    }

    getElementById(id: string): MockElement | null {
      const visit = (n: MockNode): MockElement | null => {
        if (n instanceof MockElement && n.id === id) return n;
        for (const c of n.childNodes) {
          const found = visit(c);
          if (found) return found;
        }
        return null;
      };
      return visit(this.body);
    }

    querySelectorAll(selector: string): MockElement[] {
      const m = selector.match(/^\[data-testid="(.+)"\]$/);
      const visit = (n: MockNode, out: MockElement[]) => {
        if (n instanceof MockElement) {
          if (m && n.getAttribute('data-testid') === m[1]) out.push(n);
        }
        n.childNodes.forEach((c) => visit(c, out));
      };
      const res: MockElement[] = [];
      visit(this.body, res);
      return res;
    }
  }

  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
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
    removeEventListener: (t: string, fn: Function, opts?: any) =>
      doc.removeEventListener(t, fn, opts),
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
    assert.ok(el, 'Expected element to exist before click');
    await act(async () => {
      el.dispatchEvent({ type: 'click', bubbles: true });
    });
  }

  async function changeInput(el: MockElement, nextVal: string) {
    assert.ok(el, 'Expected input element to exist before changeInput');
    await act(async () => {
      el.value = nextVal;
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  async function changeSelect(el: MockElement, nextVal: string) {
    assert.ok(el, 'Expected select element to exist before changeSelect');
    await act(async () => {
      el.value = nextVal;
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  async function changeCheckbox(el: MockElement, nextChecked: boolean) {
    assert.ok(el, 'Expected checkbox element to exist before changeCheckbox');
    await act(async () => {
      el.checked = nextChecked;
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  const cleanup = () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete (globalThis as any)[k];
      else (globalThis as any)[k] = v;
    }
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  };

  return {
    document: doc,
    findElements,
    findByTestId,
    clickEl,
    changeInput,
    changeSelect,
    changeCheckbox,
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

  const unmount = async () => {
    await act(async () => {
      root.unmount();
    });
  };

  return { container, navigate, unmount };
}

describe('Batch 3 UX Redesign: PrimeHypothesisLab End-to-End Verification', () => {
  test('Coverage: All 8 hypothesis operators, all 16 reused properties, AND/OR rules, and zero rounded-full pills', () => {
    for (const prop of NUMERIC_PROPERTIES) {
      const meta = PROPERTY_UX_META[prop.key];
      assert.ok(meta, `Missing reused PROPERTY_UX_META for ${prop.key}`);
      assert.ok(meta.plainLabel.trim().length > 0);
      assert.ok(meta.description.trim().length > 0);
    }

    for (const op of HYPOTHESIS_OPERATORS) {
      const meta = HYPOTHESIS_OPERATOR_UX_META[op.value];
      assert.ok(meta, `Missing HYPOTHESIS_OPERATOR_UX_META for ${op.value}`);
      assert.ok(meta.plainLabel.trim().length > 0);
      assert.ok(meta.questionMeaning.trim().length > 0);
      assert.ok(meta.example.trim().length > 0);
    }

    assert.ok(LOGICAL_OPERATOR_UX_META.AND.explanation.includes('جميع'));
    assert.ok(LOGICAL_OPERATOR_UX_META.OR.explanation.includes('على الأقل'));
    assert.ok(HYPOTHESIS_PRESET_DETAILS.length >= 4);

    // Zero rounded-full pills across src/components/primePositions/*
    const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
    for (const file of fs.readdirSync(uiDir)) {
      const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
      assert.doesNotMatch(
        content,
        /rounded-full/,
        `Forbidden rounded-full class found in ${file}`
      );
    }
  });

  test('Natural-language preview helper accurately translates single, multi-condition AND/OR, and incomplete conditions', () => {
    const surahLookup = (n: number) => (n === 1 ? 'سورة الفاتحة' : `سورة ${n}`);

    const singleHyp: HypothesisDefinition = {
      id: 'h-single',
      title: 'تجربة أولى',
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'word_char_count', operator: 'is_prime' }],
    };
    const singlePrev = formatHypothesisNaturalPreview(
      singleHyp,
      assessHypothesisIntegrity(singleHyp),
      surahLookup
    );
    assert.equal(singlePrev.isReady, true);
    assert.match(singlePrev.fullPreviewSentence, /سورة الفاتحة/);
    assert.match(singlePrev.fullPreviewSentence, /عدد حروف الكلمة/);
    assert.match(singlePrev.kindInfo.kindLabel, /أحادية الشرط/);

    const multiAndHyp: HypothesisDefinition = {
      ...singleHyp,
      id: 'h-multi-and',
      elementKind: 'verse',
      scope: 'quran',
      logicalOperator: 'AND',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_char_count', operator: 'divisible_by', divisor: 3 },
      ],
    };
    const andPrev = formatHypothesisNaturalPreview(
      multiAndHyp,
      assessHypothesisIntegrity(multiAndHyp),
      surahLookup
    );
    assert.equal(andPrev.isReady, true);
    assert.match(andPrev.fullPreviewSentence, /أكبر من 5 و/);
    assert.match(andPrev.connectorSentence, /و» \(AND\)/);
    assert.doesNotMatch(andPrev.fullPreviewSentence, /\(AND\).*\(OR\)|قوس/);

    const incompleteHyp: HypothesisDefinition = {
      ...multiAndHyp,
      id: 'h-incomplete',
      logicalOperator: 'OR',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_char_count', operator: 'divisible_by', divisor: undefined },
      ],
    };
    const incPrev = formatHypothesisNaturalPreview(
      incompleteHyp,
      assessHypothesisIntegrity(incompleteHyp),
      surahLookup
    );
    assert.equal(incPrev.isReady, false);
    assert.match(incPrev.fullPreviewSentence, /غير مكتملة/);
    assert.equal(incPrev.conditionSummaries[1].isIncompleteOrInvalid, true);
  });

  test('Interactive Scenarios 1-9, 13-17: Single/multi conditions, add/edit/delete, reorder, AND vs OR, validation blocking, presets, pending changes, and navigation persistence', async () => {
    const env = installInteractiveDomShim();
    try {
      const lab = await mountPrimeLab(env);
      await lab.navigate('hypotheses');

      // 1. Compact visual builder sections & horizontal scope toolbar exist
      assert.match(lab.container.textContent, /مختبر الفرضيات/);
      assert.ok(env.findByTestId(lab.container, 'hypothesis-definition-section'));
      assert.ok(env.findByTestId(lab.container, 'hypothesis-conditions-section'));
      assert.ok(env.findByTestId(lab.container, 'hypothesis-scope-section'));
      assert.ok(env.findByTestId(lab.container, 'prime-settings-hypotheses'));

      // Title note is provided as a hover tooltip rather than inline prose
      const titleInput = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('id') === 'hypothesis-title-input'
      )[0];
      assert.ok(titleInput);
      assert.match(titleInput.getAttribute('title') || '', /لا يدخل في الحساب الرياضي/);

      // 2. Guiding examples populate DRAFT ONLY, never auto-run, and stay freely editable
      const secondPresetBtn = env.findByTestId(
        lab.container,
        'hypothesis-preset-or_fatihah_words_prime_or_first'
      )!;
      await env.clickEl(secondPresetBtn);

      // Pending changes notice MUST appear (preset did NOT auto-run!)
      assert.ok(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'));
      // Committed KPIs still show Surah 1 prime words = 10
      assert.match(lab.container.textContent, /المفحوص \(من المجموعة الأولية\):\s*10/);

      // 3. Edit condition #1 and verify Condition #2 remains untouched (no reset!)
      const condSelectsAfterPreset = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'SELECT' &&
          el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      assert.equal(condSelectsAfterPreset.length, 4);
      // Change cond #1 operator from is_prime to gt (sets targetValue=0, user sets 4)
      await env.changeSelect(condSelectsAfterPreset[1], 'gt');
      const targetInputs = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القيمة'
      );
      await env.changeInput(targetInputs[0], '4');
      // Cond #2 must still have word_index_in_verse == 1 intact!
      const selectsCheck = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'SELECT' &&
          el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      assert.equal(selectsCheck[2].value, 'word_index_in_verse');
      assert.equal(selectsCheck[3].value, 'eq');

      // 4. Add Condition #3, then Reorder Condition #2 down (swap #2 and #3), and delete #3
      const addBtn = env.findByTestId(lab.container, 'hypothesis-add-condition')!;
      await env.clickEl(addBtn);
      assert.ok(env.findByTestId(lab.container, 'hypothesis-condition-card-2'));
      assert.ok(env.findByTestId(lab.container, 'hypothesis-condition-connector-0'));
      assert.ok(env.findByTestId(lab.container, 'hypothesis-condition-connector-1'));

      // Change Condition #3 to word_local_pos is_not_prime
      const selects3 = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'SELECT' &&
          el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      await env.changeSelect(selects3[4], 'word_local_pos');
      await env.changeSelect(selects3[5], 'is_not_prime');

      // Move Condition #3 UP to position #2
      const moveUpCond3Btn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'تحريك الشرط 3 للأعلى'
      )[0];
      await env.clickEl(moveUpCond3Btn);

      const selectsAfterMove = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'SELECT' &&
          el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      assert.equal(selectsAfterMove[2].value, 'word_local_pos');
      assert.equal(selectsAfterMove[3].value, 'is_not_prime');
      assert.equal(selectsAfterMove[4].value, 'word_index_in_verse');
      assert.equal(selectsAfterMove[5].value, 'eq');

      // Delete the moved word_local_pos condition (now at card index 1 -> 2nd delete button)
      const deleteBtns = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.getAttribute('aria-label') === 'حذف الشرط'
      );
      assert.equal(deleteBtns.length, 3);
      await env.clickEl(deleteBtns[1]);
      assert.equal(env.findByTestId(lab.container, 'hypothesis-condition-card-2'), null);

      // Remaining 2 conditions: word_char_count > 4 OR word_index_in_verse == 1 (all 29 words of Fatihah)
      const runBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      await env.clickEl(runBtn);
      assert.equal(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'), null);
      assert.match(lab.container.textContent, /المفحوص \(من كامل النطاق\):\s*29/);

      const whatFoundOr = env.findByTestId(lab.container, 'hypothesis-results-what-found')!.textContent;
      const orMatch = whatFoundOr.match(/الحالات المحققة ونسبة المطابقة(\d+)/);
      assert.ok(orMatch, 'Should display matched count for OR run');
      const orMatchedCount = parseInt(orMatch[1], 10);

      // 5. Switch to AND and run -> matched count must strictly decrease (AND <= OR)
      const andBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'و (AND)'
      )[0];
      await env.clickEl(andBtn);
      assert.ok(env.findByTestId(lab.container, 'hypothesis-pending-changes-notice'));
      const runBtn2 = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      await env.clickEl(runBtn2);
      const whatFoundAnd = env.findByTestId(lab.container, 'hypothesis-results-what-found')!.textContent;
      const andMatch = whatFoundAnd.match(/الحالات المحققة ونسبة المطابقة(\d+)/);
      assert.ok(andMatch, 'Should display matched count for AND run');
      const andMatchedCount = parseInt(andMatch[1], 10);
      assert.ok(andMatchedCount < orMatchedCount, `Expected AND (${andMatchedCount}) < OR (${orMatchedCount})`);

      // Verify plain interpretation explicitly references AND
      const interpText = env.findByTestId(lab.container, 'hypothesis-results-interpretation')!.textContent;
      assert.match(interpText, /و \(AND\)/);

      // 6. Incomplete condition disables Run CTA and preserves committed result
      const selectsNow = env.findElements(
        lab.container,
        (el) =>
          el.tagName === 'SELECT' &&
          el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      await env.changeSelect(selectsNow[1], 'divisible_by');
      const divisorInput = env.findElements(
        lab.container,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القاسم'
      )[0];
      await env.changeInput(divisorInput, '');

      const draftWarning = env.findByTestId(lab.container, 'draft-integrity-warning');
      assert.ok(draftWarning, 'Must show blocking reason for incomplete condition');
      assert.match(draftWarning.textContent, /يتعذر تشغيل الفرضية حالياً/);

      const runBtnBlocked = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      assert.equal(runBtnBlocked.disabled, true, 'Run button must be disabled when draft is invalid/incomplete');
      // Committed result still belongs to previous valid run (29 full-scope words, NOT overwritten)
      assert.match(lab.container.textContent, /المفحوص \(من كامل النطاق\):\s*29/);

      // 7. Navigate away while having a pending invalid draft AND a committed failed tab -> both preserved!
      const failedTabBtn = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('الحالات المخالفة')
      )[0];
      await env.clickEl(failedTabBtn);

      await lab.navigate('surahs');
      await lab.navigate('hypotheses');

      // Incomplete draft, blocking warning, disabled run button, AND committed result + failed tab preserved
      assert.ok(env.findByTestId(lab.container, 'draft-integrity-warning'));
      const runBtnAfterNav = env.findElements(
        lab.container,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      assert.equal(runBtnAfterNav.disabled, true);
      assert.match(lab.container.textContent, /مخالف للفرضية/);

      await lab.unmount();
    } finally {
      env.cleanup();
    }
  });

  test('Scenarios 10-12: Independent vs Circular vs Tautological rendering, baseline availability, and small-sample alerts', () => {
    const hafsIndex = getCachedQuranicPositionIndex(
      kufiCorpusRaw as QuranSurahCorpus[],
      BASELINE_STANDARD_PROFILE
    );
    const noop = () => {};

    // Independent with onlyPrimePositioned=true -> baseline comparable, small-sample alert visible for Fatihah verses (N=4 <= 20)
    const independentHtml = renderToStaticMarkup(
      React.createElement(PrimeHypothesisLab, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        onOpenInReader: noop,
        initialHypothesis: {
          id: 'ux-indep',
          title: 'أولية كلمات آيات الفاتحة',
          elementKind: 'verse',
          scope: 'surah',
          surahNumber: 1,
          coordinateMode: 'local',
          onlyPrimePositioned: true,
          logicalOperator: 'AND',
          conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
        },
      })
    );
    assert.match(independentHtml, /data-testid="hypothesis-results-what-tested"/);
    assert.match(independentHtml, /data-testid="hypothesis-results-what-found"/);
    assert.match(independentHtml, /data-testid="hypothesis-results-interpretation"/);
    assert.match(independentHtml, /data-testid="hypothesis-baseline-comparison"/);
    assert.match(independentHtml, /data-testid="hypothesis-small-sample-warning"/);

    // Non-prime-filtered (onlyPrimePositioned=false) explains honestly why baseline comparison is not active
    const unFilteredHtml = renderToStaticMarkup(
      React.createElement(PrimeHypothesisLab, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        onOpenInReader: noop,
        initialHypothesis: {
          id: 'ux-all',
          title: 'جميع آيات الفاتحة',
          elementKind: 'verse',
          scope: 'surah',
          surahNumber: 1,
          coordinateMode: 'local',
          onlyPrimePositioned: false,
          logicalOperator: 'AND',
          conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
        },
      })
    );
    assert.doesNotMatch(unFilteredHtml, /data-testid="hypothesis-baseline-comparison"/);
    assert.match(unFilteredHtml, /المقارنة المرجعية بخط الأساس غير متاحة لأن الفرضية المنفذة تشمل جميع العناصر/);

    // Circular hypothesis explains circular limit & blocks baseline discovery claim
    const circularHtml = renderToStaticMarkup(
      React.createElement(PrimeHypothesisLab, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        onOpenInReader: noop,
        initialHypothesis: {
          id: 'ux-circ',
          title: 'دائرية',
          elementKind: 'verse',
          scope: 'quran',
          coordinateMode: 'local',
          onlyPrimePositioned: true,
          logicalOperator: 'AND',
          conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'is_prime' }],
        },
      })
    );
    assert.match(circularHtml, /تحقق ناتج عن شرط تصفية مسبق/);
    assert.match(circularHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/);
  });
});
