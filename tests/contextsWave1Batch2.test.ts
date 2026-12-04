import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  OverlayProvider,
  useOverlayContext,
  useOverlayRegistration
} from '../src/components/overlay/OverlayContext';
import {
  AppearanceProvider,
  useAppearance,
  MIN_UI_SCALE,
  MAX_UI_SCALE,
  DEFAULT_UI_SCALE,
  DEFAULT_FONT_SCALE,
  DEFAULT_SMALL_FONT_SCALE
} from '../src/context/AppearanceContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards
} from '../src/context/StatisticalStandardsContext';
import {
  BASELINE_STANDARD_PROFILE,
  STORAGE_KEY_STANDARDS,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine';

function installMinimalDomShim() {
  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLIFrameElement: (globalThis as any).HTMLIFrameElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    localStorage: (globalThis as any).localStorage,
  };

  class MockNode {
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
    listeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    value = '';
    selected = false;

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }

    get options(): MockElement[] {
      return this.childNodes.filter((c): c is MockElement => c instanceof MockElement && c.tagName === 'OPTION');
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
      if (name === 'value') this.value = String(value);
    }

    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }

    removeAttribute(name: string) {
      this.attributes.delete(name);
    }

    addEventListener(type: string, fn: Function) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(fn);
    }

    removeEventListener(type: string, fn: Function) {
      this.listeners.get(type)?.delete(fn);
    }

    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 100, right: 200, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) };
    }
  }

  class MockHTMLIFrameElement extends MockElement {}

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    createElement(tag: string) { return new MockElement(tag, doc); },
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
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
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

  const windowListeners = new Map<string, Set<Function>>();
  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36' },
    HTMLIFrameElement: MockHTMLIFrameElement,
    HTMLElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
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
  (globalThis as any).HTMLIFrameElement = MockHTMLIFrameElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).localStorage = mockLocalStorage;

  return {
    document: doc,
    localStorage: mockLocalStorage,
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

describe('Wave 1 Batch 2: Shared Contexts State Safety & Lifecycle', () => {
  describe('1. OverlayContext', () => {
    test('handles nested overlays, closing inner while outer stays open, out-of-order close, unregistered unregister, and unmount cleanup under StrictMode', async () => {
      const env = installMinimalDomShim();
      env.document.body.style.overflow = 'auto';

      let latestCtx: ReturnType<typeof useOverlayContext> | null = null;
      const CtxSpy: React.FC = () => {
        latestCtx = useOverlayContext();
        return null;
      };

      const RegisteredModal: React.FC<{ id: string; isOpen: boolean; lockScroll?: boolean }> = ({
        id,
        isOpen,
        lockScroll = true
      }) => {
        useOverlayRegistration({ id, type: 'modal', isOpen, lockScroll });
        return null;
      };

      const container = env.document.createElement('div');
      const root = createRoot(container);

      const renderTree = async (
        strict: boolean,
        modals: Array<{ id: string; isOpen: boolean; lockScroll?: boolean; mounted?: boolean }>
      ) => {
        const tree = React.createElement(
          OverlayProvider,
          null,
          React.createElement(CtxSpy),
          ...modals
            .filter(m => m.mounted !== false)
            .map(m =>
              React.createElement(RegisteredModal, {
                key: m.id,
                id: m.id,
                isOpen: m.isOpen,
                lockScroll: m.lockScroll ?? true
              })
            )
        );
        await act(async () => {
          root.render(strict ? React.createElement(React.StrictMode, null, tree) : tree);
        });
      };

      try {
        // 1. Open outer modal in StrictMode
        await renderTree(true, [{ id: 'outer', isOpen: true, lockScroll: true }]);
        assert.equal(env.document.body.style.overflow, 'hidden');
        assert.equal(latestCtx!.activeOverlays.length, 1);
        assert.equal(latestCtx!.topmostOverlayId, 'outer');

        // 2. Calling unregisterOverlay for an unknown id must NOT unlock body scroll
        await act(async () => {
          latestCtx!.unregisterOverlay('not-registered');
        });
        assert.equal(env.document.body.style.overflow, 'hidden');
        assert.equal(latestCtx!.activeOverlays.length, 1);

        // 3. Open nested inner modal + non-locking tooltip in StrictMode
        await renderTree(true, [
          { id: 'outer', isOpen: true, lockScroll: true },
          { id: 'inner', isOpen: true, lockScroll: true },
          { id: 'tip', isOpen: true, lockScroll: false },
        ]);
        assert.equal(env.document.body.style.overflow, 'hidden');
        assert.equal(latestCtx!.activeOverlays.length, 3);
        assert.equal(latestCtx!.topmostOverlayId, 'tip');

        // 4. Close inner modal while outer remains open -> scroll MUST remain locked
        await renderTree(true, [
          { id: 'outer', isOpen: true, lockScroll: true },
          { id: 'inner', isOpen: false, lockScroll: true },
          { id: 'tip', isOpen: false, lockScroll: false },
        ]);
        assert.equal(env.document.body.style.overflow, 'hidden');
        assert.equal(latestCtx!.activeOverlays.length, 1);
        assert.equal(latestCtx!.topmostOverlayId, 'outer');

        // 5. Re-open inner modal, then close OUTER first (out-of-order) -> scroll MUST stay locked while inner is open
        await renderTree(true, [
          { id: 'outer', isOpen: true, lockScroll: true },
          { id: 'inner', isOpen: true, lockScroll: true },
        ]);
        await renderTree(true, [
          { id: 'outer', isOpen: false, lockScroll: true },
          { id: 'inner', isOpen: true, lockScroll: true },
        ]);
        assert.equal(env.document.body.style.overflow, 'hidden');
        assert.equal(latestCtx!.topmostOverlayId, 'inner');

        // 6. Unmount inner modal directly without setting isOpen=false -> scroll MUST restore to 'auto'
        await renderTree(true, [{ id: 'inner', isOpen: true, mounted: false }]);
        assert.equal(latestCtx!.activeOverlays.length, 0);
        assert.equal(env.document.body.style.overflow, 'auto');

        // 7. Re-register same id with lockScroll: true -> false -> unmount -> no leaked lock
        await act(async () => {
          latestCtx!.registerOverlay({ id: 'manual-1', type: 'modal', lockScroll: true });
          latestCtx!.registerOverlay({ id: 'manual-1', type: 'modal', lockScroll: true });
        });
        assert.equal(env.document.body.style.overflow, 'hidden');
        await act(async () => {
          latestCtx!.registerOverlay({ id: 'manual-1', type: 'tooltip', lockScroll: false });
        });
        assert.equal(env.document.body.style.overflow, 'auto');
        await act(async () => {
          latestCtx!.unregisterOverlay('manual-1');
        });
        assert.equal(env.document.body.style.overflow, 'auto');
      } finally {
        await act(async () => {
          root.unmount();
        });
        await new Promise(resolve => setTimeout(resolve, 10));
        env.restore();
      }
    });

    test('releases remaining scroll locks when OverlayProvider itself unmounts', async () => {
      const env = installMinimalDomShim();
      env.document.body.style.overflow = 'scroll';

      let latestCtx: ReturnType<typeof useOverlayContext> | null = null;
      const CtxSpy: React.FC = () => {
        latestCtx = useOverlayContext();
        return null;
      };

      const container = env.document.createElement('div');
      const root = createRoot(container);

      try {
        await act(async () => {
          root.render(
            React.createElement(OverlayProvider, null, React.createElement(CtxSpy))
          );
        });
        await act(async () => {
          latestCtx!.registerOverlay({ id: 'orphan', type: 'modal', lockScroll: true });
        });
        assert.equal(env.document.body.style.overflow, 'hidden');

        await act(async () => {
          root.unmount();
        });
        assert.equal(env.document.body.style.overflow, 'scroll');
      } finally {
        await new Promise(resolve => setTimeout(resolve, 10));
        env.restore();
      }
    });
  });

  describe('2. AppearanceContext', () => {
    test('handles rapid consecutive zoomIn/zoomOut without stale closures, clamps bounds, syncs preset/toast, memoizes context, and cleans up toast timer on unmount', async () => {
      const env = installMinimalDomShim();
      let latestCtx: ReturnType<typeof useAppearance> | null = null;
      const seenValues: Array<ReturnType<typeof useAppearance>> = [];

      const Consumer: React.FC = () => {
        const ctx = useAppearance();
        latestCtx = ctx;
        seenValues.push(ctx);
        return null;
      };

      const container = env.document.createElement('div');
      const root = createRoot(container);

      const renderApp = async (extraKey = 0) => {
        await act(async () => {
          root.render(
            React.createElement(
              AppearanceProvider,
              null,
              React.createElement(Consumer, { key: extraKey })
            )
          );
        });
      };

      try {
        await renderApp(0);
        assert.equal(latestCtx!.uiScale, DEFAULT_UI_SCALE);
        assert.equal(latestCtx!.fontScale, DEFAULT_FONT_SCALE);
        assert.equal(latestCtx!.smallFontScale, DEFAULT_SMALL_FONT_SCALE);
        assert.equal(latestCtx!.preset, 'medium');

        // Rapid consecutive zoomIn calls in the same batch (120 -> 130 -> 140 -> 150)
        await act(async () => {
          latestCtx!.zoomIn();
          latestCtx!.zoomIn();
          latestCtx!.zoomIn();
        });
        assert.equal(latestCtx!.uiScale, 150);
        assert.equal(latestCtx!.preset, 'custom');
        assert.equal(latestCtx!.zoomToast, 'تكبير الواجهة: 150٪ (Ctrl +)');

        // Rapid consecutive zoomOut calls (150 -> 140 -> 130 -> 120) -> matches 'medium' preset again!
        await act(async () => {
          latestCtx!.zoomOut();
          latestCtx!.zoomOut();
          latestCtx!.zoomOut();
        });
        assert.equal(latestCtx!.uiScale, 120);
        assert.equal(latestCtx!.preset, 'medium');
        assert.equal(latestCtx!.zoomToast, 'تصغير الواجهة: 120٪ (Ctrl -)');

        // Simultaneous fontScale + smallFontScale + uiScale updates matching 'small' preset (100/100/100)
        await act(async () => {
          latestCtx!.setFontScale(100);
          latestCtx!.setSmallFontScale(100);
          latestCtx!.setUiScale(100);
        });
        assert.equal(latestCtx!.uiScale, 100);
        assert.equal(latestCtx!.fontScale, 100);
        assert.equal(latestCtx!.smallFontScale, 100);
        assert.equal(latestCtx!.preset, 'small');

        // Test preset transition and max/min clamping
        await act(async () => {
          latestCtx!.applyPreset('ultra');
        });
        assert.equal(latestCtx!.uiScale, MAX_UI_SCALE);
        assert.equal(latestCtx!.preset, 'ultra');
        await act(async () => {
          latestCtx!.zoomIn();
          latestCtx!.zoomIn();
        });
        assert.equal(latestCtx!.uiScale, MAX_UI_SCALE);

        await act(async () => {
          latestCtx!.setUiScale(MIN_UI_SCALE);
          latestCtx!.zoomOut();
        });
        assert.equal(latestCtx!.uiScale, MIN_UI_SCALE);

        // Reset defaults
        await act(async () => {
          latestCtx!.resetDefaults();
        });
        assert.equal(latestCtx!.uiScale, DEFAULT_UI_SCALE);
        assert.equal(latestCtx!.preset, 'medium');

        // Verify memoization: re-rendering child without changing provider state keeps exact same context value ref
        const valBefore = latestCtx!;
        await renderApp(1);
        assert.strictEqual(latestCtx, valBefore, 'Context value must be memoized across unrelated re-renders');

        // Verify timer cleanup on unmount: trigger a toast then unmount immediately; spy clearTimeout
        let clearedCount = 0;
        const origClearTimeout = globalThis.clearTimeout;
        (globalThis as any).clearTimeout = (id: any) => {
          clearedCount++;
          return origClearTimeout(id);
        };
        try {
          await act(async () => {
            latestCtx!.zoomIn();
          });
          const beforeUnmountClears = clearedCount;
          await act(async () => {
            root.unmount();
          });
          assert.ok(
            clearedCount > beforeUnmountClears,
            'Unmounting AppearanceProvider must clear active zoomToast timer'
          );
        } finally {
          (globalThis as any).clearTimeout = origClearTimeout;
        }
      } finally {
        await new Promise(resolve => setTimeout(resolve, 10));
        env.restore();
      }
    });
  });

  describe('3. StatisticalStandardsContext', () => {
    test('edits built-in rules via workingDrafts without auto-cloning, explicitly creates custom profile with user name, accumulates updates on immutable id, rejects invalid rules, and handles deleteCustomProfile', async () => {
      const env = installMinimalDomShim();
      let latestCtx: ReturnType<typeof useStatisticalStandards> | null = null;

      const Consumer: React.FC = () => {
        latestCtx = useStatisticalStandards();
        return null;
      };

      const container = env.document.createElement('div');
      const root = createRoot(container);

      try {
        await act(async () => {
          root.render(
            React.createElement(StatisticalStandardsProvider, null, React.createElement(Consumer))
          );
        });

        const baselineSnapshot = JSON.stringify(BASELINE_STANDARD_PROFILE);
        assert.equal(latestCtx!.activeProfile.id, BASELINE_STANDARD_PROFILE.id);
        assert.equal(latestCtx!.customProfiles.length, 0);

        // 1. Invalid rule update on built-in MUST fail, NOT create a clone, NOT mutate built-in, NOT persist invalid state
        let invalidResult: ReturnType<typeof latestCtx.updateActiveProfileRules> | null = null;
        await act(async () => {
          invalidResult = latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            mappingRules: {
              ...prev.mappingRules,
              'أ': {
                sourceGrapheme: 'أ',
                sourceName: 'ألف مهموزة',
                action: 'map_single',
                targetCategoryId: 'non_existent_category_id',
                description: ''
              }
            }
          }));
        });
        assert.equal(invalidResult!.success, false);
        assert.ok(invalidResult!.error && invalidResult!.error.length > 0);
        assert.equal(latestCtx!.customProfiles.length, 0, 'Invalid update must not create a custom profile');
        assert.equal(latestCtx!.activeProfile.id, BASELINE_STANDARD_PROFILE.id);
        assert.equal(JSON.stringify(BASELINE_STANDARD_PROFILE), baselineSnapshot);

        // Empty categories rejection
        let emptyCatResult: ReturnType<typeof latestCtx.updateActiveProfileRules> | null = null;
        await act(async () => {
          emptyCatResult = latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            categories: []
          }));
        });
        assert.equal(emptyCatResult!.success, false);
        assert.equal(latestCtx!.customProfiles.length, 0);

        // 2. Valid consecutive updates starting from built-in -> updates workingDraft WITHOUT auto-creating custom profile
        let res1: ReturnType<typeof latestCtx.updateActiveProfileRules> | null = null;
        let res2: ReturnType<typeof latestCtx.updateActiveProfileRules> | null = null;
        await act(async () => {
          res1 = latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            wordRules: {
              ...prev.wordRules,
              tokenizationStrategy: 'waw_conjunction'
            }
          }));
          res2 = latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            wordRules: {
              ...prev.wordRules,
              lemmatizationEnabled: false
            }
          }));
        });

        assert.equal(res1!.success, true);
        assert.equal(res2!.success, true);
        assert.equal(res1!.profileId, BASELINE_STANDARD_PROFILE.id);
        assert.equal(res2!.profileId, BASELINE_STANDARD_PROFILE.id);
        assert.equal(latestCtx!.customProfiles.length, 0, 'Editing built-in must NOT auto-create a custom profile');
        assert.equal(latestCtx!.hasActiveWorkingDraft, true);
        assert.equal(latestCtx!.isBaselineActive, false);
        assert.equal(latestCtx!.activeProfile.wordRules.tokenizationStrategy, 'waw_conjunction');
        assert.equal(latestCtx!.activeProfile.wordRules.lemmatizationEnabled, false);
        assert.equal(
          JSON.stringify(BASELINE_STANDARD_PROFILE),
          baselineSnapshot,
          'Original built-in baseline profile must remain completely unmodified'
        );

        // 3. Explicit createCustomProfile creates ONE named user custom profile, keeping immutable id across subsequent edits
        let createdCustomId = '';
        await act(async () => {
          const created = latestCtx!.createCustomProfile({
            name: 'معيار مخصص لاختبار الدفعة',
            description: 'نسخة مسماة صراحة'
          });
          assert.equal(created.success, true);
          createdCustomId = created.profileId || '';
          latestCtx!.setActiveProfileId(createdCustomId);
        });

        assert.equal(latestCtx!.customProfiles.length, 1);
        assert.equal(latestCtx!.activeProfile.id, createdCustomId);
        assert.equal(latestCtx!.activeProfile.name, 'معيار مخصص لاختبار الدفعة');
        assert.equal(latestCtx!.activeProfile.isBuiltIn, false);

        // Consecutive updates on custom profile preserve immutable id & user-given name
        await act(async () => {
          latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            wordRules: {
              ...prev.wordRules,
              lemmatizationEnabled: true
            }
          }));
        });
        assert.equal(latestCtx!.customProfiles.length, 1);
        assert.equal(latestCtx!.activeProfile.id, createdCustomId);
        assert.equal(latestCtx!.activeProfile.name, 'معيار مخصص لاختبار الدفعة');

        // Verify hash and localStorage parity
        const expectedHash = computeStatisticalProfileHash(latestCtx!.activeProfile);
        assert.equal(latestCtx!.activeProfile.hash, expectedHash);
        const storedRaw = env.localStorage.getItem(STORAGE_KEY_STANDARDS);
        assert.ok(storedRaw, 'Standards must be persisted in localStorage');
        const stored = JSON.parse(storedRaw!);
        assert.equal(stored.activeProfileId, latestCtx!.activeProfile.id);
        assert.equal(stored.customProfiles.length, 1);
        assert.equal(stored.customProfiles[0].id, createdCustomId);
        assert.equal(stored.customProfiles[0].hash, expectedHash);

        // 4. Invalid update on existing custom profile must reject without altering state/localStorage
        const hashBeforeInvalid = latestCtx!.activeProfile.hash;
        let invalidCustomRes: ReturnType<typeof latestCtx.updateActiveProfileRules> | null = null;
        await act(async () => {
          invalidCustomRes = latestCtx!.updateActiveProfileRules((prev) => ({
            ...prev,
            name: ''
          }));
        });
        assert.equal(invalidCustomRes!.success, false);
        assert.equal(latestCtx!.activeProfile.hash, hashBeforeInvalid);
        assert.equal(JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!).customProfiles[0].hash, hashBeforeInvalid);

        // 5. Switch activeProfileId and immediately deleteCustomProfile in the same batch (no stale activeProfileId closure)
        const customIdToDelete = latestCtx!.activeProfile.id;
        await act(async () => {
          latestCtx!.resetToBaseline();
          latestCtx!.setActiveProfileId(customIdToDelete);
          latestCtx!.deleteCustomProfile(customIdToDelete);
        });
        assert.equal(latestCtx!.customProfiles.length, 0);
        assert.equal(latestCtx!.activeProfileId, BASELINE_STANDARD_PROFILE.id);
        assert.equal(latestCtx!.activeProfile.id, BASELINE_STANDARD_PROFILE.id);

        const storedAfterDelete = JSON.parse(env.localStorage.getItem(STORAGE_KEY_STANDARDS)!);
        assert.equal(storedAfterDelete.customProfiles.length, 0);
        assert.equal(storedAfterDelete.activeProfileId, BASELINE_STANDARD_PROFILE.id);
      } finally {
        await act(async () => {
          root.unmount();
        });
        await new Promise(resolve => setTimeout(resolve, 10));
        env.restore();
      }
    });
  });
});
