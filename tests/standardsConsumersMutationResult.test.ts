import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { LexicalFilterControlPanel } from '../src/components/LexicalFilterControlPanel';
import { ResearcherSettingsView } from '../src/components/standards/ResearcherSettingsView';
import { StatisticalStandardsLab } from '../src/components/StatisticalStandardsLab';
import { DEFAULT_LEXICAL_OPTIONS, LexicalFilterOptions } from '../src/utils/lexicalFilters';
import {
  BASELINE_STANDARD_PROFILE,
  STORAGE_KEY_STANDARDS,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine';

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
        arr.filter(item => !(item.fn === fn && item.capture === capture))
      );
    }

    dispatchEvent(ev: any) {
      ev.target = this;
      const path: MockNode[] = [];
      let cur: MockNode | null = this;
      while (cur) {
        path.push(cur);
        cur = cur.parentNode;
      }
      if (this.ownerDocument) path.push(this.ownerDocument);

      // Capture phase (top-down)
      for (let i = path.length - 1; i >= 0; i--) {
        if (ev._stopped) break;
        const node = path[i];
        ev.currentTarget = node;
        const listeners = [...(node.listeners.get(ev.type) || [])].filter(l => l.capture);
        for (const l of listeners) {
          l.fn.call(node, ev);
          if (ev._immediateStopped) break;
        }
      }

      // Bubble phase (bottom-up)
      if (ev.bubbles) {
        for (let i = 0; i < path.length; i++) {
          if (ev._stopped) break;
          const node = path[i];
          ev.currentTarget = node;
          const listeners = [...(node.listeners.get(ev.type) || [])].filter(l => !l.capture);
          for (const l of listeners) {
            l.fn.call(node, ev);
            if (ev._immediateStopped) break;
          }
        }
      }
      return !ev.defaultPrevented;
    }
  }

  class MockStyle {
    private props = new Map<string, string>();
    overflow = '';
    zoom = '';

    setProperty(name: string, val: string) {
      this.props.set(name, String(val));
    }

    getPropertyValue(name: string) {
      return this.props.get(name) ?? '';
    }

    removeProperty(name: string) {
      this.props.delete(name);
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style = new MockStyle();
    _classes = new Set<string>();
    _value = '';
    _checked = false;
    selected = false;
    disabled = false;
    type = '';

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }

    get value() {
      return this._value;
    }

    set value(v: string) {
      this._value = String(v ?? '');
    }

    get checked() {
      return this._checked;
    }

    set checked(v: boolean) {
      this._checked = Boolean(v);
    }

    get options(): MockElement[] {
      const result: MockElement[] = [];
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (child.tagName === 'OPTION') result.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return result;
    }

    get classList() {
      const self = this;
      return {
        add(...names: string[]) { names.forEach(n => self._classes.add(n)); },
        remove(...names: string[]) { names.forEach(n => self._classes.delete(n)); },
        contains(n: string) { return self._classes.has(n); }
      };
    }

    get className() {
      return Array.from(this._classes).join(' ');
    }

    set className(val: string) {
      this._classes = new Set(String(val || '').split(/\s+/).filter(Boolean));
    }

    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'class') this.className = value;
      if (name === 'value') this._value = String(value);
      if (name === 'type') this.type = String(value);
      if (name === 'disabled') this.disabled = true;
    }

    getAttribute(name: string) {
      if (name === 'class') return this.className;
      return this.attributes.get(name) ?? null;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
      if (name === 'disabled') this.disabled = false;
    }

    focus() {
      if (this.ownerDocument) {
        this.ownerDocument.activeElement = this;
      }
    }

    scrollIntoView() {}

    querySelectorAll(selector: string): MockElement[] {
      const matches: MockElement[] = [];
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (matchesSimpleSelector(child, selector)) {
              matches.push(child);
            }
            walk(child);
          }
        }
      };
      walk(this);
      return matches;
    }

    querySelector(selector: string): MockElement | null {
      return this.querySelectorAll(selector)[0] || null;
    }

    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 100, right: 200, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) };
    }
  }

  function matchesSimpleSelector(el: MockElement, selector: string): boolean {
    const parts = selector.split(',').map(s => s.trim()).filter(Boolean);
    return parts.some(part => {
      if (part.startsWith('#')) {
        return el.getAttribute('id') === part.slice(1);
      }
      const attrMatch = part.match(/^([a-z0-9*_-]+)?\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/i);
      if (attrMatch) {
        const tag = attrMatch[1];
        const attr = attrMatch[2];
        const val = attrMatch[3];
        if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
        const actual = el.getAttribute(attr);
        return val === undefined ? actual !== null : actual === val;
      }
      const baseTag = part.split(':')[0].trim().toUpperCase();
      if (!baseTag) return false;
      return el.tagName === baseTag;
    });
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
    _immediateStopped = false;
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

    stopImmediatePropagation() {
      this._stopped = true;
      this._immediateStopped = true;
    }
  }

  const doc: any = new MockNode(9, '#document');
  doc.activeElement = null;
  doc.createElement = (tag: string) => {
    const upper = tag.toUpperCase();
    if (upper === 'INPUT') return new MockHTMLInputElement(tag, doc);
    if (upper === 'SELECT') return new MockHTMLSelectElement(tag, doc);
    if (upper === 'TEXTAREA') return new MockHTMLTextAreaElement(tag, doc);
    if (upper === 'IFRAME') return new MockHTMLIFrameElement(tag, doc);
    return new MockElement(tag, doc);
  };
  doc.createElementNS = (_ns: string, tag: string) => new MockElement(tag, doc);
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
  doc.getElementById = (id: string) => {
    return doc.documentElement.querySelector(`[id="${id}"]`);
  };
  doc.querySelector = (selector: string) => doc.documentElement.querySelector(selector);
  doc.querySelectorAll = (selector: string) => doc.documentElement.querySelectorAll(selector);

  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.appendChild(doc.documentElement);

  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };

  const windowListeners = new Map<string, Set<Function>>();
  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    navigator: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36',
      clipboard: { writeText: async () => {} }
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
    addEventListener(type: string, fn: Function) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) {
      windowListeners.get(type)?.delete(fn);
    },
    getComputedStyle: () => ({ direction: 'rtl', getPropertyValue: () => '' }),
  };
  doc.defaultView = mockWindow;

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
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
    const walk = (node: MockNode) => {
      if (node instanceof MockElement && predicate(node)) out.push(node);
      for (const c of node.childNodes) walk(c);
    };
    walk(root);
    return out;
  };

  const getReactProps = (el: MockElement): Record<string, any> => {
    const key = Object.keys(el).find(k => k.startsWith('__reactProps$'));
    return key ? (el as any)[key] : {};
  };

  const clickElement = async (el: MockElement) => {
    await act(async () => {
      const ev = new MockEvent('click', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
    });
  };

  const triggerReactChange = async (el: MockElement, nextVal: string | boolean) => {
    await act(async () => {
      const props = getReactProps(el);
      if (typeof nextVal === 'boolean') {
        el.checked = nextVal;
        if (typeof props.onChange === 'function') {
          props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
        } else {
          el.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
        }
      } else {
        el.value = nextVal;
        if (typeof props.onChange === 'function') {
          props.onChange({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
        } else {
          el.dispatchEvent(new MockEvent('input', { bubbles: true, cancelable: true }));
          el.dispatchEvent(new MockEvent('change', { bubbles: true, cancelable: true }));
        }
      }
    });
  };

  return {
    document: doc,
    localStorage: mockLocalStorage,
    MockEvent,
    findElements,
    clickElement,
    triggerReactChange,
    restore() {
      delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) {
          delete (globalThis as any)[k];
        } else {
          (globalThis as any)[k] = v;
        }
      }
    }
  };
}

function seedInvalidNameCustomProfile(localStorage: { setItem: (k: string, v: string) => void }) {
  const invalidCustomProfile = {
    ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
    id: 'custom_corrupt_no_name',
    name: '', // Triggers validateStatisticalProfile error: "اسم المعيار (name) مفقود"
    isBuiltIn: false,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    hash: 'CORRUPT01'
  };
  localStorage.setItem(
    STORAGE_KEY_STANDARDS,
    JSON.stringify({
      version: 1,
      activeProfileId: invalidCustomProfile.id,
      customProfiles: [invalidCustomProfile]
    })
  );
  return invalidCustomProfile;
}

describe('Batch 2 Supplemental Review: Consumers of updateActiveProfileRules', () => {
  test('1. LexicalFilterControlPanel: valid wordRules edit reflects in UI & localStorage; rejected edit shows role="alert" error and does not save', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    const Harness: React.FC = () => {
      const [opts, setOpts] = React.useState<LexicalFilterOptions>(DEFAULT_LEXICAL_OPTIONS);
      return React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          StatisticalStandardsProvider,
          null,
          React.createElement(LexicalFilterControlPanel, {
            options: opts,
            onChange: setOpts,
            defaultExpanded: true
          })
        )
      );
    };

    try {
      // --- A. Valid edit of a custom standard ---
      await act(async () => {
        root.render(React.createElement(Harness));
      });

      const wawBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('فصل واو العطف فقط')
      )[0];
      assert.ok(wawBtn, 'Tokenization button must render');

      await env.clickElement(wawBtn);

      assert.equal(
        env.findElements(container, el => el.getAttribute('role') === 'alert').length,
        0,
        'No error alert should be shown on valid edit'
      );
      assert.ok(
        env.findElements(container, el => el.tagName === 'BUTTON' && el.textContent.includes('استعادة المعيار الكانوني')).length > 0,
        'UI must reflect active custom profile after valid edit'
      );

      const storedAfterValid = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.equal(storedAfterValid.customProfiles.length, 0, 'Editing built-in must not auto-create a custom profile');
      const savedDraft = storedAfterValid.workingDrafts?.['preset_baseline_28'];
      assert.ok(savedDraft, 'Baseline rule edit must be persisted in workingDrafts');
      assert.equal(savedDraft.wordRules.tokenizationStrategy, 'waw_conjunction');
      assert.equal(
        savedDraft.hash,
        computeStatisticalProfileHash(savedDraft)
      );

      // --- B. Invalid edit rejected by updateActiveProfileRules ---
      await act(async () => {
        root.unmount();
      });

      const seededInvalid = seedInvalidNameCustomProfile(env.localStorage);
      const rawBeforeRejected = env.localStorage.getItem(STORAGE_KEY_STANDARDS);
      const root2 = createRoot(container);

      await act(async () => {
        root2.render(React.createElement(Harness));
      });

      const cliticsBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('فصل اللواصق الصرفية (Clitics)')
      )[0];
      assert.ok(cliticsBtn, 'Clitics tokenization button must render');

      await env.clickElement(cliticsBtn);

      const alerts = env.findElements(container, el => el.getAttribute('role') === 'alert');
      assert.equal(alerts.length, 1, 'Rejected rule mutation must render role="alert" error banner');
      assert.ok(
        alerts[0].textContent.includes('اسم المعيار (name) مفقود'),
        `Alert must show engine rejection message, got: ${alerts[0].textContent}`
      );
      assert.equal(
        env.localStorage.getItem(STORAGE_KEY_STANDARDS),
        rawBeforeRejected,
        'localStorage must remain unchanged when mutation is rejected'
      );
      assert.equal(
        JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!).customProfiles[0].wordRules.tokenizationStrategy,
        seededInvalid.wordRules.tokenizationStrategy
      );

      await act(async () => {
        root2.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('2. ResearcherSettingsView: valid subletter & word updates persist; rejected edits display cycleAlert and do not persist', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);
    const root = createRoot(container);

    const renderView = (section: 'subletters' | 'words' = 'subletters') =>
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          StatisticalStandardsProvider,
          null,
          React.createElement(ResearcherSettingsView, {
            onBackToWorkflow: () => {},
            onOpenNewCategoryModal: () => {},
            initialSection: section
          })
        )
      );

    try {
      // --- A. Valid edit in ResearcherSettingsView ---
      await act(async () => {
        root.render(renderView('subletters'));
      });

      const laamBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('تفعيل وحدة اللام ألف')
      )[0];
      assert.ok(laamBtn, 'Laam-Alif toggle button must render');

      await env.clickElement(laamBtn);

      assert.ok(
        env.findElements(container, el => el.tagName === 'BUTTON' && el.textContent.includes('مفعلة مستقلة (تعطيل)')).length > 0,
        'UI must reflect active Laam-Alif rule'
      );
      assert.ok(
        container.textContent.includes('تعديلات نشطة غير محفوظة كمعيار مستقل'),
        'Header indicator must show active working draft status'
      );

      const storedAfterValid = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.equal(storedAfterValid.customProfiles.length, 0, 'Toggling Laam-Alif on baseline must not auto-create a custom profile');
      const savedDraft = storedAfterValid.workingDrafts?.['preset_baseline_28'];
      assert.ok(savedDraft);
      const savedLaam = savedDraft.contextualRules.find(
        (r: any) => r.id === 'rule_laam_alif'
      );
      assert.equal(savedLaam?.enabled, true);

      await act(async () => {
        root.unmount();
      });

      // --- B. Invalid edit rejected by updateActiveProfileRules (Sila checkbox + word radio) ---
      seedInvalidNameCustomProfile(env.localStorage);
      const rawBeforeRejected = env.localStorage.getItem(STORAGE_KEY_STANDARDS);
      const root2 = createRoot(container);

      await act(async () => {
        root2.render(renderView('subletters'));
      });

      const silaCheckbox = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.type === 'checkbox'
      )[0];
      assert.ok(silaCheckbox, 'Sila checkbox must render');

      await env.triggerReactChange(silaCheckbox, false);

      assert.ok(
        container.textContent.includes('اسم المعيار (name) مفقود'),
        'cycleAlert banner in ResearcherSettingsView must display engine rejection error'
      );
      assert.equal(
        env.localStorage.getItem(STORAGE_KEY_STANDARDS),
        rawBeforeRejected,
        'localStorage must remain untouched after rejected update in ResearcherSettingsView'
      );

      // Switch to words section and test radio handler rejection
      const wordsNavBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'تجزئة الكلمات'
      )[0];
      assert.ok(wordsNavBtn);
      await env.clickElement(wordsNavBtn);

      // Dismiss alert first so we verify the radio handler triggers it again
      const closeAlertBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'إغلاق'
      )[0];
      assert.ok(closeAlertBtn);
      await env.clickElement(closeAlertBtn);
      assert.equal(container.textContent.includes('اسم المعيار (name) مفقود'), false);

      const radios = env.findElements(
        container,
        el => el.tagName === 'INPUT' && el.type === 'radio'
      );
      assert.equal(radios.length, 3);
      await env.triggerReactChange(radios[1], true);

      assert.ok(
        container.textContent.includes('اسم المعيار (name) مفقود'),
        'Word tokenization radio handler must display engine rejection error in cycleAlert'
      );
      assert.equal(env.localStorage.getItem(STORAGE_KEY_STANDARDS), rawBeforeRejected);

      await act(async () => {
        root2.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });

  test('3. StatisticalStandardsLab: valid batch assign & add category close/clear/save; rejected mutations keep selection & modal inputs open with error', async () => {
    const env = installInteractiveDomShim();
    const container = env.document.createElement('div');
    env.document.body.appendChild(container);

    const mountLab = () =>
      React.createElement(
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
              React.createElement(StatisticalStandardsLab)
            )
          )
        )
      );

    try {
      // --- A. Valid batch assign & valid Add Category ---
      const root1 = createRoot(container);
      await act(async () => {
        root1.render(mountLab());
      });

      // Select one letter tile ('ب') directly in the unified table and assign it to 'alif' via batch toolbar
      const selectBaBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label')?.includes('باء')
      )[0];
      assert.ok(selectBaBtn, 'Letter selection button for باء must exist');
      await env.clickElement(selectBaBtn);
      assert.equal(selectBaBtn.getAttribute('aria-pressed'), 'true');

      const batchSelect = env.findElements(
        container,
        el =>
          el.tagName === 'SELECT' &&
          el.options.some(o => o.textContent.includes('اختر الفئة المستهدفة'))
      )[0];
      assert.ok(batchSelect, 'Batch assign select must appear when letters are selected');
      await env.triggerReactChange(batchSelect, 'alif');

      // On valid batch assign, selection clears (row moves from 'baa' into 'alif') and storage updates
      const selectBaBtnAfter = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label')?.includes('باء')
      )[0];
      assert.ok(selectBaBtnAfter);
      assert.equal(selectBaBtnAfter.getAttribute('aria-pressed'), 'false', 'Selection must clear after valid batch assign');
      const storedAfterBatch = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.equal(storedAfterBatch.customProfiles.length, 0, 'Batch assign on baseline must not auto-create a custom profile');
      assert.equal(storedAfterBatch.workingDrafts?.['preset_baseline_28']?.mappingRules['ب'].targetCategoryId, 'alif');

      // Navigate to Researcher view -> Categories -> Open Add Category Modal
      const researcherEntryBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      assert.ok(researcherEntryBtn);
      await env.clickElement(researcherEntryBtn);

      const categoriesTabBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'الفئات المخصصة'
      )[0];
      assert.ok(categoriesTabBtn);
      await env.clickElement(categoriesTabBtn);

      const openNewCatBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إضافة فئة إحصائية جديدة')
      )[0];
      assert.ok(openNewCatBtn);
      await env.clickElement(openNewCatBtn);

      // Modal renders via portal into document.body
      const modalDialog = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog'
      )[0];
      assert.ok(modalDialog, 'Add Category modal dialog must open');

      const modalInputs = env.findElements(modalDialog, el => el.tagName === 'INPUT');
      assert.equal(modalInputs.length, 4);
      await env.triggerReactChange(modalInputs[0], 'custom_test_cat');
      await env.triggerReactChange(modalInputs[1], 'فئة اختبارية');
      await env.triggerReactChange(modalInputs[2], '۞');

      const saveCatBtn = env.findElements(
        modalDialog,
        el => el.tagName === 'BUTTON' && el.textContent.includes('حفظ الفئة')
      )[0];
      assert.ok(saveCatBtn);
      await env.clickElement(saveCatBtn);

      // Modal must close on success and category must persist
      assert.equal(
        env.findElements(env.document.body, el => el.getAttribute('role') === 'dialog').length,
        0,
        'Add Category modal must close after valid save'
      );
      const storedAfterCat = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
      assert.ok(
        storedAfterCat.workingDrafts?.['preset_baseline_28']?.categories.some((c: any) => c.id === 'custom_test_cat'),
        'New category must be persisted in active baseline working draft'
      );

      await act(async () => {
        root1.unmount();
      });

      // --- B. Rejected mutations in StatisticalStandardsLab ---
      seedInvalidNameCustomProfile(env.localStorage);
      const rawBeforeRejected = env.localStorage.getItem(STORAGE_KEY_STANDARDS);
      const root2 = createRoot(container);

      await act(async () => {
        root2.render(mountLab());
      });

      // B1. Rejected Batch Assign MUST show cycleAlert and MUST NOT clear selectedLetters
      const selectBaBtn2 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.getAttribute('aria-label')?.includes('باء')
      )[0];
      assert.ok(selectBaBtn2);
      await env.clickElement(selectBaBtn2);
      assert.equal(selectBaBtn2.getAttribute('aria-pressed'), 'true');

      const batchSelect2 = env.findElements(
        container,
        el =>
          el.tagName === 'SELECT' &&
          el.options.some(o => o.textContent.includes('اختر الفئة المستهدفة'))
      )[0];
      assert.ok(batchSelect2);
      await env.triggerReactChange(batchSelect2, 'alif');

      assert.ok(
        container.textContent.includes('اسم المعيار (name) مفقود'),
        'cycleAlert must display engine rejection reason on failed batch assign'
      );
      assert.equal(
        selectBaBtn2.getAttribute('aria-pressed'),
        'true',
        'selectedLetters MUST NOT be cleared when batch assign is rejected'
      );

      // B2. Rejected Batch Reset MUST also keep selectedLetters intact
      const batchResetBtn = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('استعادة المحدد')
      )[0];
      assert.ok(batchResetBtn);
      await env.clickElement(batchResetBtn);
      assert.equal(
        selectBaBtn2.getAttribute('aria-pressed'),
        'true',
        'selectedLetters MUST NOT be cleared when batch reset is rejected'
      );

      // B3. Rejected Add Category MUST keep modal open, preserve user inputs, and display engine error
      const researcherBtn2 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إعدادات الباحثين المتخصصين')
      )[0];
      await env.clickElement(researcherBtn2);

      const catTabBtn2 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.trim() === 'الفئات المخصصة'
      )[0];
      await env.clickElement(catTabBtn2);

      const openModalBtn2 = env.findElements(
        container,
        el => el.tagName === 'BUTTON' && el.textContent.includes('إضافة فئة إحصائية جديدة')
      )[0];
      await env.clickElement(openModalBtn2);

      const modalDialog2 = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog'
      )[0];
      assert.ok(modalDialog2);

      const modalInputs2 = env.findElements(modalDialog2, el => el.tagName === 'INPUT');
      await env.triggerReactChange(modalInputs2[0], 'kept_id');
      await env.triggerReactChange(modalInputs2[1], 'مسمى محفوظ');
      await env.triggerReactChange(modalInputs2[2], '★');

      const saveCatBtn2 = env.findElements(
        modalDialog2,
        el => el.tagName === 'BUTTON' && el.textContent.includes('حفظ الفئة')
      )[0];
      await env.clickElement(saveCatBtn2);

      const stillOpenDialogs = env.findElements(
        env.document.body,
        el => el.getAttribute('role') === 'dialog'
      );
      assert.equal(stillOpenDialogs.length, 1, 'Modal MUST remain open when updateActiveProfileRules fails');
      assert.ok(
        stillOpenDialogs[0].textContent.includes('اسم المعيار (name) مفقود'),
        'Modal must display engine rejection reason in newCatError'
      );
      const preservedInputs = env.findElements(stillOpenDialogs[0], el => el.tagName === 'INPUT');
      assert.equal(preservedInputs[0].value, 'kept_id', 'Modal ID input must remain intact after rejection');
      assert.equal(preservedInputs[1].value, 'مسمى محفوظ', 'Modal label input must remain intact after rejection');
      assert.equal(preservedInputs[2].value, '★', 'Modal symbol input must remain intact after rejection');
      assert.equal(
        env.localStorage.getItem(STORAGE_KEY_STANDARDS),
        rawBeforeRejected,
        'localStorage must not be modified on rejected mutations'
      );

      await act(async () => {
        root2.unmount();
      });
    } finally {
      await new Promise(resolve => setTimeout(resolve, 10));
      env.restore();
    }
  });
});
