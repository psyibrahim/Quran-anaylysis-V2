import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { PrimePositionsLab } from '../src/components/primePositions/PrimePositionsLab';
import { PrimeRelationsDetector } from '../src/components/primePositions/PrimeRelationsDetector';
import { PrimeHypothesisLab } from '../src/components/primePositions/PrimeHypothesisLab';
import { PlainWarningCard } from '../src/components/primePositions/PlainWarningCard';
import {
  buildBaselineUnavailableExplanation,
  buildHierarchyExplanation,
  buildHypothesisIssueExplanation,
  buildRelationWarningExplanation,
  buildSmallSampleExplanation,
} from '../src/components/primePositions/warningExplanations';
import {
  assessHierarchicalRepetition,
  assessHypothesisIntegrity,
  assessRelationIntegrity,
  HypothesisDefinition,
  HypothesisIntegrityIssueCode,
  RelationIntegrityIssueCode,
  RelationQueryConfig,
} from '../src/utils/primePositionsEngine';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import kufiCorpusRaw from '../src/data/quranCorpus.json';
import { QuranSurahCorpus } from '../src/types';

function installMiniDom() {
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
  }

  const doc = new MockDocument();
  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => storageMap.set(k, String(v)),
    removeItem: (k: string) => storageMap.delete(k),
    clear: () => storageMap.clear(),
  };

  const win: any = {
    document: doc,
    localStorage: mockLocalStorage,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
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

  async function changeSelect(el: MockElement, nextVal: string | number) {
    await act(async () => {
      el.value = String(nextVal);
      const props = getReactProps(el);
      props?.onChange?.({ target: el, currentTarget: el });
    });
  }

  return {
    document: doc,
    findElements,
    findByTestId,
    clickEl,
    changeInput,
    changeSelect,
    cleanup: () => Object.assign(globalThis, saved),
  };
}

describe('Plain-Language Warning Explanations & Quick-Fix Actions', () => {
  test('All 13 RelationIntegrityIssueCodes return plain-Arabic explanations and working quick-fix updaters', () => {
    const allRelationCodes: RelationIntegrityIssueCode[] = [
      'invalid_scope_surah',
      'unsupported_property_for_kind',
      'self_property_comparison',
      'unary_operator_ignores_property_a',
      'prefilter_one_side_already_prime',
      'prefilter_second_already_prime',
      'prefilter_prime_divisor_constraint',
      'prefilter_sum_even_composite',
      'deterministic_first_surah_local_global',
      'impossible_surah_offset_local_global',
      'deterministic_hierarchical_relation',
      'impossible_hierarchical_relation',
      'surah_constant_pair_in_single_surah',
    ];

    const baseConfig: RelationQueryConfig = {
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_local_pos',
      propertyB: 'word_global_pos',
      operator: 'gt',
    };

    for (const code of allRelationCodes) {
      const startingConfig: RelationQueryConfig = {
        ...baseConfig,
        surahNumber: code === 'invalid_scope_surah' ? 999 : 1,
      };
      let currentConfig = { ...startingConfig };
      const exp = buildRelationWarningExplanation({
        config: currentConfig,
        integrity: {
          status: code === 'invalid_scope_surah' || code === 'unsupported_property_for_kind' ? 'invalid_input' : 'tautological',
          isIndependentDiscovery: false,
          label: `اختبار ${code}`,
          summary: `ملخص ${code}`,
          issues: [{ code, message: `رسالة ${code}` }],
        },
        onUpdateConfig: (updater) => {
          currentConfig = updater(currentConfig);
        },
      });

      assert.ok(exp, `Missing explanation for relation code ${code}`);
      assert.ok(exp.plainTitle.trim().length > 5, `Empty plainTitle for ${code}`);
      assert.ok(exp.plainSummary.trim().length > 10, `Empty plainSummary for ${code}`);
      assert.ok(exp.whyText.trim().length > 10, `Empty whyText for ${code}`);
      assert.ok(exp.exampleText.trim().length > 10, `Empty exampleText for ${code}`);
      assert.ok(exp.howToFixText.trim().length > 10, `Empty howToFixText for ${code}`);
      assert.ok(exp.quickFix, `Expected quickFix for relation code ${code}`);
      exp.quickFix.onApply();
      assert.notDeepEqual(currentConfig, startingConfig, `quickFix for ${code} must modify draft config`);
    }

    // Applying quick-fix on self_property_comparison makes the real engine config independent
    let selfCfg: RelationQueryConfig = {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_word_count',
      propertyB: 'verse_word_count',
      operator: 'eq',
    };
    const selfAssessment = assessRelationIntegrity(selfCfg);
    const selfExp = buildRelationWarningExplanation({
      config: selfCfg,
      integrity: selfAssessment,
      onUpdateConfig: (updater) => {
        selfCfg = updater(selfCfg);
      },
    });
    assert.ok(selfExp?.quickFix);
    selfExp.quickFix.onApply();
    assert.equal(assessRelationIntegrity(selfCfg).isIndependentDiscovery, true);
  });

  test('All 23 HypothesisIntegrityIssueCodes, small-sample, hierarchy & baseline statuses return complete plain explanations', () => {
    const allHypothesisCodes: HypothesisIntegrityIssueCode[] = [
      'invalid_divisor',
      'invalid_target_value',
      'invalid_scope_surah',
      'unsupported_property_for_kind',
      'prefilter_same_property_prime',
      'prefilter_same_property_not_prime',
      'prefilter_deterministic_bound',
      'prefilter_impossible_non_prime_equality',
      'prefilter_impossible_composite_divisor',
      'prefilter_impossible_mod_residue',
      'prefilter_global_later_surah_parity',
      'surah_constant_in_single_surah_scope',
      'self_property_comparison',
      'trivial_divisor_one',
      'impossible_mod_target',
      'deterministic_positive_domain_bound',
      'duplicate_condition',
      'contradictory_or_complementary_conditions',
      'contradictory_range_or_modulo_conditions',
      'tautological_range_or_conditions',
      'deterministic_first_surah_local_global',
      'impossible_surah_offset_local_global',
      'no_conditions',
    ];

    const baseHyp: HypothesisDefinition = {
      id: 'test-hyp',
      title: 'اختبار',
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [
        { id: 'c1', property: 'word_local_pos', operator: 'mod_eq', divisor: 2, targetValue: 1 },
        { id: 'c2', property: 'word_char_count', operator: 'is_prime' },
      ],
    };

    for (const code of allHypothesisCodes) {
      let currentHyp = {
        ...baseHyp,
        conditions: baseHyp.conditions.map((c) => ({ ...c })),
      };
      const exp = buildHypothesisIssueExplanation({
        hypothesis: currentHyp,
        issue: { code, conditionId: code === 'no_conditions' ? undefined : 'c1', message: `رسالة ${code}` },
        onUpdateHypothesis: (updater) => {
          currentHyp = updater(currentHyp);
        },
      });

      assert.ok(exp.plainTitle.trim().length > 5, `Empty plainTitle for ${code}`);
      assert.ok(exp.plainSummary.trim().length > 10, `Empty plainSummary for ${code}`);
      assert.ok(exp.whyText.trim().length > 10, `Empty whyText for ${code}`);
      assert.ok(exp.exampleText.trim().length > 10, `Empty exampleText for ${code}`);
      assert.ok(exp.howToFixText.trim().length > 10, `Empty howToFixText for ${code}`);
      assert.ok(exp.quickFix, `Expected quickFix for hypothesis code ${code}`);
      exp.quickFix.onApply();
    }

    // Small sample explanation
    let expanded = false;
    const smallExp = buildSmallSampleExplanation({
      sampleSize: 4,
      threshold: 20,
      shiftPoints: 25,
      groupLabel: 'آيات الفاتحة',
      scope: 'surah',
      onExpandToQuran: () => {
        expanded = true;
      },
    });
    assert.ok(smallExp.whyText.length > 15);
    assert.ok(smallExp.exampleText.includes('25.00'));
    assert.ok(smallExp.quickFix);
    smallExp.quickFix.onApply();
    assert.equal(expanded, true);

    // Hierarchy explanation
    const hierarchy = assessHierarchicalRepetition('word', ['surah_total_verses']);
    let upgradedKind = '';
    const hierExp = buildHierarchyExplanation({
      assessment: hierarchy,
      onChangeElementKind: (k) => {
        upgradedKind = k;
      },
    });
    assert.ok(hierExp);
    assert.ok(hierExp.whyText.includes('السورة'));
    assert.ok(hierExp.quickFix);
    hierExp.quickFix.onApply();
    assert.equal(upgradedKind, 'surah');

    // Baseline unavailable statuses
    for (const status of [
      'invalid_definition',
      'circular_definition',
      'tautological_definition',
      'insufficient_prime_elements',
      'insufficient_non_prime_elements',
      'insufficient_both_elements',
    ] as const) {
      const bExp = buildBaselineUnavailableExplanation({
        status,
        onDisablePrimeFilter: () => {},
      });
      assert.ok(bExp.plainTitle.length > 5);
      assert.ok(bExp.whyText.length > 15);
      assert.ok(bExp.exampleText.length > 15);
      assert.ok(bExp.howToFixText.length > 10);
    }

    // PlainWarningCard renders progressive disclosure <details> without rounded-full
    const cardHtml = renderToStaticMarkup(
      React.createElement(PlainWarningCard, {
        dataTestId: 'sample-plain-card',
        tone: 'warning',
        explanation: smallExp,
      })
    );
    assert.match(cardHtml, /<details[^>]*data-testid="sample-plain-card-details"/);
    assert.match(cardHtml, /لماذا لا يصلح هذا؟ عرض الشرح والمثال/);
    assert.match(cardHtml, /لماذا تحدث المشكلة؟/);
    assert.match(cardHtml, /مثال بالأرقام:/);
    assert.match(cardHtml, /كيف تتجاوزها؟/);
    assert.doesNotMatch(cardHtml, /rounded-full/);
  });

  test('Interactive Quick-Fix buttons in Relations & Hypothesis Labs repair draft warnings without auto-running', async () => {
    const env = installMiniDom();
    try {
      const corpus = kufiCorpusRaw as QuranSurahCorpus[];
      const index = getCachedQuranicPositionIndex(corpus, BASELINE_STANDARD_PROFILE);

      // 1. PrimeRelationsDetector interactive quick-fix (self comparison -> distinct properties, draft only)
      const relContainer = env.document.createElement('div');
      env.document.body.appendChild(relContainer);
      const relRoot = createRoot(relContainer as unknown as Element);

      await act(async () => {
        relRoot.render(
          React.createElement(
            StatisticalStandardsProvider,
            null,
            React.createElement(PrimeRelationsDetector, {
              index,
              onOpenInReader: () => {},
            })
          )
        );
      });

      const relSelects = env.findElements(
        relContainer,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') !== 'سورة كاشف العلاقات'
      );
      // Set operator to 'gt' and propertyB = propertyA ('word_local_pos') -> triggers self_property_comparison
      await env.changeSelect(relSelects[1], 'gt');
      await env.changeSelect(relSelects[2], 'word_local_pos');
      const draftRelWarning = env.findByTestId(relContainer, 'draft-relation-integrity-warning');
      assert.ok(draftRelWarning, 'Self comparison warning must appear');
      assert.match(draftRelWarning.textContent, /لماذا لا يصلح هذا؟/);
      assert.match(draftRelWarning.textContent, /مثال بالأرقام:/);

      const relQuickFixBtn = env.findByTestId(relContainer, 'draft-relation-integrity-warning-quickfix');
      assert.ok(relQuickFixBtn, 'Quick-fix button must appear on draft relation warning');
      await env.clickEl(relQuickFixBtn);

      // Draft warning clears AND pending notice shows (did NOT auto-run committed result)
      assert.equal(env.findByTestId(relContainer, 'draft-relation-integrity-warning'), null);
      assert.ok(env.findByTestId(relContainer, 'relation-pending-changes-notice'));

      await act(async () => relRoot.unmount());

      // 2. PrimeHypothesisLab interactive quick-fix (missing divisor -> fixes to 2 on draft without auto-running)
      const hypContainer = env.document.createElement('div');
      env.document.body.appendChild(hypContainer);
      const hypRoot = createRoot(hypContainer as unknown as Element);

      await act(async () => {
        hypRoot.render(
          React.createElement(
            StatisticalStandardsProvider,
            null,
            React.createElement(PrimeHypothesisLab, {
              index,
              activeMushafLabel: 'حفص عن عاصم',
              activeProfileId: BASELINE_STANDARD_PROFILE.id,
              activeProfileName: BASELINE_STANDARD_PROFILE.name,
              onOpenInReader: () => {},
            })
          )
        );
      });

      const hypSelects = env.findElements(
        hypContainer,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      await env.changeSelect(hypSelects[1], 'divisible_by');
      const divisorInput = env.findElements(
        hypContainer,
        (el) => el.tagName === 'INPUT' && el.getAttribute('aria-label') === 'القاسم'
      )[0];
      await env.changeInput(divisorInput, '');

      const condWarn = env.findByTestId(hypContainer, 'hypothesis-condition-warning-0');
      assert.ok(condWarn, 'Condition warning card must appear for missing divisor');
      assert.match(condWarn.textContent, /القاسم/);

      const draftWarn = env.findByTestId(hypContainer, 'draft-integrity-warning');
      assert.ok(draftWarn, 'Draft integrity warning must appear');
      const hypQuickFixBtn = env.findByTestId(hypContainer, 'draft-integrity-warning-quickfix');
      assert.ok(hypQuickFixBtn, 'Quick-fix button must appear on draft hypothesis warning');
      await env.clickEl(hypQuickFixBtn);

      // Warning resolved & pending notice preserved (never auto-runs!)
      assert.equal(env.findByTestId(hypContainer, 'draft-integrity-warning'), null);
      assert.ok(env.findByTestId(hypContainer, 'hypothesis-pending-changes-notice'));

      await act(async () => hypRoot.unmount());
    } finally {
      env.cleanup();
    }
  });
});
