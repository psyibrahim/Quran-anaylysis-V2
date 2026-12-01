import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { PrimeRelationsDetector } from '../src/components/primePositions/PrimeRelationsDetector';
import { PrimeHypothesisLab } from '../src/components/primePositions/PrimeHypothesisLab';
import { PrimeWordsSection } from '../src/components/primePositions/PrimeWordsSection';
import { PrimeVersesSection } from '../src/components/primePositions/PrimeVersesSection';
import { PrimeSurahsSection } from '../src/components/primePositions/PrimeSurahsSection';
import { PrimeLettersSection } from '../src/components/primePositions/PrimeLettersSection';
import { HorizontalScrollRibbon } from '../src/components/primePositions/HorizontalScrollRibbon';
import { formatVerseSnippet } from '../src/components/primePositions/verseSnippet';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import kufiCorpusRaw from '../src/data/quranCorpus.json';
import { QuranSurahCorpus } from '../src/types';

function installTestDom(overflowConfig?: { scrollWidth: number; clientWidth: number }) {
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
    scrollLeft = 0;

    constructor(tagName: string) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
    }

    get scrollWidth() {
      if (this.attrs.get('class')?.includes('overflow-x-auto') && overflowConfig) {
        return overflowConfig.scrollWidth;
      }
      return 300;
    }

    get clientWidth() {
      if (this.attrs.get('class')?.includes('overflow-x-auto') && overflowConfig) {
        return overflowConfig.clientWidth;
      }
      return 300;
    }

    scrollBy(opts: { left?: number }) {
      this.scrollLeft += opts?.left ?? 0;
    }

    closest(selector: string) {
      if (selector === '[dir="rtl"]') {
        let cur: MockNode | null = this;
        while (cur) {
          if (cur instanceof MockElement && cur.attrs.get('dir') === 'rtl') return cur;
          cur = cur.parentNode;
        }
      }
      return null;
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
    addEventListener: () => {},
    removeEventListener: () => {},
    getComputedStyle: () => ({ direction: 'rtl', getPropertyValue: () => '' }),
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
  (globalThis as any).Event = class {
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
    changeSelect,
    cleanup: () => Object.assign(globalThis, saved),
  };
}

describe('Prime Lab UX Refinements (Verse Snippets, Quick Ribbon Arrows, Unified Words/Verses Cards)', () => {
  test('1. formatVerseSnippet truncates long verses cleanly and keeps short verses whole', () => {
    assert.equal(formatVerseSnippet('  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ  ', 7), 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
    assert.equal(
      formatVerseSnippet('كلمة1 كلمة2 كلمة3 كلمة4 كلمة5 كلمة6 كلمة7 كلمة8 كلمة9', 5),
      'كلمة1 كلمة2 كلمة3 كلمة4 كلمة5 ...'
    );
    assert.equal(formatVerseSnippet('', 7), '');
  });

  test('2. Inspected Cases Log shows verse text snippets when elementKind is verse in both Relations & Hypothesis Labs', async () => {
    const env = installTestDom();
    try {
      const corpus = kufiCorpusRaw as QuranSurahCorpus[];
      const index = getCachedQuranicPositionIndex(corpus, BASELINE_STANDARD_PROFILE);

      // A. PrimeRelationsDetector -> switch elementKind to 'verse', run, verify verse snippet appears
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

      const relVerseBtn = env.findElements(
        relContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الآيات'
      )[0];
      assert.ok(relVerseBtn, 'Must find الآيات button in PrimeRelationsDetector');
      await env.clickEl(relVerseBtn);

      const relQuranBtn = env.findElements(
        relContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'القرآن كاملاً'
      )[0];
      assert.ok(relQuranBtn, 'Must find القرآن كاملاً button in PrimeRelationsDetector');
      await env.clickEl(relQuranBtn);

      // Select propertyB = 'verse_word_count' so verse_local_pos == verse_word_count has matched verses
      const relSelects = env.findElements(
        relContainer,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') !== 'سورة كاشف العلاقات'
      );
      await env.changeSelect(relSelects[2], 'verse_word_count');

      const relRunBtn = env.findElements(
        relContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('فحص العلاقة العددية')
      )[0];
      assert.ok(relRunBtn, 'Must find فحص العلاقة العددية button');
      await env.clickEl(relRunBtn);

      const relTableSnippets = env.findElements(
        relContainer,
        (el) => (el.getAttribute('data-testid') || '').startsWith('relation-case-verse-snippet-')
      );
      assert.ok(relTableSnippets.length > 0, 'Relation table view must display verse snippets when الآيات is selected');
      assert.ok(
        relTableSnippets.some((s) => s.textContent.trim().length > 8),
        'Relation verse snippet must render authentic Quranic verse text'
      );

      // Verify cards view also displays verse snippets
      const relCardsBtn = env.findElements(
        relContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'بطاقات'
      )[0];
      assert.ok(relCardsBtn);
      await env.clickEl(relCardsBtn);
      const relCardsSnippets = env.findElements(
        relContainer,
        (el) => (el.getAttribute('data-testid') || '').startsWith('relation-case-verse-snippet-')
      );
      assert.ok(relCardsSnippets.length > 0, 'Relation cards view must also display verse snippets');

      await act(async () => relRoot.unmount());

      // B. PrimeHypothesisLab -> switch elementKind to 'آية', set verse_word_count is_prime, run, verify verse snippet appears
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

      const hypVerseBtn = env.findElements(
        hypContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'آية'
      )[0];
      assert.ok(hypVerseBtn, 'Must find آية button in PrimeHypothesisLab');
      await env.clickEl(hypVerseBtn);

      const hypSelects = env.findElements(
        hypContainer,
        (el) => el.tagName === 'SELECT' && el.getAttribute('aria-label') !== 'سورة مختبر الفرضيات'
      );
      await env.changeSelect(hypSelects[0], 'verse_word_count');

      const hypRunBtn = env.findElements(
        hypContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.includes('تشغيل اختبار الفرضية')
      )[0];
      assert.ok(hypRunBtn, 'Must find تشغيل اختبار الفرضية button');
      await env.clickEl(hypRunBtn);

      const hypCardsSnippets = env.findElements(
        hypContainer,
        (el) => (el.getAttribute('data-testid') || '').startsWith('hypothesis-case-verse-snippet-')
      );
      assert.ok(hypCardsSnippets.length > 0, 'Hypothesis cards view must display verse snippets when آية is selected');
      assert.ok(
        hypCardsSnippets.some((s) => s.textContent.trim().length > 8),
        'Hypothesis verse snippet must render authentic Quranic verse text'
      );

      // Verify table view also displays verse snippets
      const hypTableBtn = env.findElements(
        hypContainer,
        (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'جدول'
      )[0];
      assert.ok(hypTableBtn);
      await env.clickEl(hypTableBtn);
      const hypTableSnippets = env.findElements(
        hypContainer,
        (el) => (el.getAttribute('data-testid') || '').startsWith('hypothesis-case-verse-snippet-')
      );
      assert.ok(hypTableSnippets.length > 0, 'Hypothesis table view must also display verse snippets');

      await act(async () => hypRoot.unmount());
    } finally {
      env.cleanup();
    }
  });

  test('3. HorizontalScrollRibbon displays edge arrows only on overflow and scrolls RTL track cleanly', async () => {
    // Case A: overflowing -> arrows appear and left click shifts scrollLeft negatively in RTL
    const envOverflow = installTestDom({ scrollWidth: 960, clientWidth: 320 });
    try {
      const container = envOverflow.document.createElement('div');
      container.setAttribute('dir', 'rtl');
      envOverflow.document.body.appendChild(container);
      const root = createRoot(container as unknown as Element);

      await act(async () => {
        root.render(
          React.createElement(
            HorizontalScrollRibbon,
            { label: 'تصفية سريعة:', dataTestId: 'test-ribbon', itemSignature: 20 },
            React.createElement('button', { type: 'button' }, 'خيار ١'),
            React.createElement('button', { type: 'button' }, 'خيار ٢')
          )
        );
      });

      const rightBtn = envOverflow.findByTestId(container, 'test-ribbon-scroll-right');
      const leftBtn = envOverflow.findByTestId(container, 'test-ribbon-scroll-left');
      assert.ok(rightBtn, 'Right scroll arrow must render when overflowing');
      assert.ok(leftBtn, 'Left scroll arrow must render when overflowing');
      assert.equal(rightBtn.disabled, true, 'At RTL start, right scroll button is disabled');
      assert.equal(leftBtn.disabled, false, 'At RTL start, left scroll button is enabled');

      await envOverflow.clickEl(leftBtn);
      const track = envOverflow.findElements(
        container,
        (el) => Boolean(el.getAttribute('class')?.includes('overflow-x-auto'))
      )[0];
      assert.ok(track.scrollLeft < 0, 'Clicking left arrow in RTL must scroll negatively');

      await act(async () => root.unmount());
    } finally {
      envOverflow.cleanup();
    }

    // Case B: fits inside container -> arrows stay hidden
    const envFit = installTestDom({ scrollWidth: 280, clientWidth: 320 });
    try {
      const container = envFit.document.createElement('div');
      container.setAttribute('dir', 'rtl');
      envFit.document.body.appendChild(container);
      const root = createRoot(container as unknown as Element);

      await act(async () => {
        root.render(
          React.createElement(
            HorizontalScrollRibbon,
            { label: 'وصول سريع:', dataTestId: 'test-fit-ribbon', itemSignature: 2 },
            React.createElement('button', { type: 'button' }, 'خيار ١')
          )
        );
      });

      assert.equal(envFit.findByTestId(container, 'test-fit-ribbon-scroll-right'), null);
      assert.equal(envFit.findByTestId(container, 'test-fit-ribbon-scroll-left'), null);
      await act(async () => root.unmount());
    } finally {
      envFit.cleanup();
    }
  });

  test('4. PrimeWordsSection matches PrimeVersesSection right-rail card layout with colored prime words & all quick ribbons render cleanly', () => {
    const corpus = kufiCorpusRaw as QuranSurahCorpus[];
    const index = getCachedQuranicPositionIndex(corpus, BASELINE_STANDARD_PROFILE);
    const noop = () => {};

    const wordsHtml = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index,
        scope: 'surah',
        surahNumber: 1,
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );

    const versesHtml = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index,
        scope: 'surah',
        surahNumber: 1,
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );

    const surahsHtml = renderToStaticMarkup(
      React.createElement(PrimeSurahsSection, {
        index,
        onOpenInReader: noop,
      })
    );

    const lettersHtml = renderToStaticMarkup(
      React.createElement(PrimeLettersSection, {
        index,
        scope: 'surah',
        surahNumber: 1,
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );

    // Unified horizontal card geometry with right-hand metadata rail on both Verses & Words
    assert.match(versesHtml, /md:w-\[216px\] lg:w-\[228px\]/);
    assert.match(wordsHtml, /data-testid="prime-words-unified-list"/);
    assert.match(wordsHtml, /md:w-\[216px\] lg:w-\[228px\]/);
    assert.match(wordsHtml, /flex flex-col md:flex-row items-stretch/);
    assert.match(wordsHtml, /text-xl leading-\[2\.25\]/);
    // Prime word inside verse is highlighted in teal
    assert.match(wordsHtml, /bg-\[#1A5C5C\] dark:bg-\[#2B7470\] text-\[#FAF8F2\]/);

    // Quick ribbons carry their testids and zero rounded-full pills
    assert.match(surahsHtml, /data-testid="prime-surahs-quick-ribbon"/);
    assert.match(versesHtml, /data-testid="prime-verses-quick-ribbon"/);
    assert.match(wordsHtml, /data-testid="prime-words-quick-ribbon"/);
    assert.match(lettersHtml, /data-testid="prime-letters-quick-ribbon"/);

    for (const html of [wordsHtml, versesHtml, surahsHtml, lettersHtml]) {
      assert.doesNotMatch(html, /rounded-full/);
    }
  });
});
