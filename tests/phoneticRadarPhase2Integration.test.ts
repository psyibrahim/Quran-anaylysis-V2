import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import {
  StatisticalStandardsProvider,
  useStatisticalStandards,
} from '../src/context/StatisticalStandardsContext';
import { PhoneticRadarAnalysis } from '../src/components/PhoneticRadarAnalysis';
import { buildPhoneticRadarAndMakharijAnalysis } from '../src/utils/phoneticRadarAdapter';
import { calculatePhoneticStats, type TajweedRiwayahInput } from '../src/utils/phonetics';
import { BUILT_IN_PROFILES } from '../src/utils/statisticalStandardsEngine';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';

function loadJson<T>(relPath: string): T {
  const fullPath = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const raw = loadJson<QuranSurahCorpus[] | { surahs: QuranSurahCorpus[] }>(relPath);
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const HAFS_SURAHS = loadJson<SurahData[]>('src/data/surahs_fatihah.json');
const WARSH_SURAHS = loadJson<SurahData[]>('src/data/madani/surahs_madani.json');
const HAFS_LETTER_STATS = loadJson<LetterStatsData>('src/data/letterStats_fatihah.json');
const WARSH_LETTER_STATS = loadJson<LetterStatsData>('src/data/madani/letterStats_madani.json');

function installMiniDom() {
  const saved: Record<string, any> = {};
  for (const key of [
    'window',
    'document',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLTextAreaElement',
    'HTMLIFrameElement',
    'HTMLButtonElement',
    'HTMLDivElement',
    'HTMLSpanElement',
    'SVGElement',
    'Element',
    'Node',
    'NodeFilter',
    'getComputedStyle',
    'ResizeObserver',
    'MutationObserver',
    'localStorage',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'IS_REACT_ACT_ENVIRONMENT',
  ]) {
    saved[key] = (globalThis as any)[key];
  }

  class MockNode {
    nodeType: number;
    nodeName: string;
    nodeValue: string | null = null;
    parentNode: MockNode | null = null;
    childNodes: MockNode[] = [];
    ownerDocument: any = null;
    constructor(t: number, n: string) {
      this.nodeType = t;
      this.nodeName = n;
    }
    appendChild(c: MockNode) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.childNodes.push(c);
      return c;
    }
    insertBefore(n: MockNode, ref: MockNode | null) {
      if (!ref) return this.appendChild(n);
      if (n.parentNode) n.parentNode.removeChild(n);
      const i = this.childNodes.indexOf(ref);
      n.parentNode = this;
      if (i === -1) this.childNodes.push(n);
      else this.childNodes.splice(i, 0, n);
      return n;
    }
    removeChild(c: MockNode) {
      const i = this.childNodes.indexOf(c);
      if (i >= 0) {
        this.childNodes.splice(i, 1);
        c.parentNode = null;
      }
      return c;
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const i = this.parentNode.childNodes.indexOf(this);
      return i >= 0 && i + 1 < this.parentNode.childNodes.length
        ? this.parentNode.childNodes[i + 1]
        : null;
    }
    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(v: string) {
      this.childNodes = [];
      if (v) {
        const t = new MockNode(3, '#text');
        t.nodeValue = String(v);
        t.ownerDocument = this.ownerDocument;
        this.appendChild(t);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {};
    listeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    clientWidth = 1000;
    clientHeight = 700;
    _value = '';
    selected = false;
    constructor(tag: string, doc: any) {
      super(1, tag.toUpperCase());
      this.tagName = tag.toUpperCase();
      this.ownerDocument = doc;
    }
    get value(): string {
      if (this.tagName === 'SELECT') {
        const chosen = this.options.find((o) => o.selected);
        if (chosen) return chosen._value;
      }
      return this._value;
    }
    set value(v: string) {
      const s = String(v ?? '');
      this._value = s;
      if (this.tagName === 'SELECT') {
        for (const o of this.options) {
          o.selected = o._value === s;
        }
      }
    }
    get options(): MockElement[] {
      const result: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c instanceof MockElement) {
            if (c.tagName === 'OPTION') result.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return result;
    }
    get classList() {
      const self = this;
      return {
        add(...n: string[]) {
          n.forEach((x) => self._classes.add(x));
        },
        remove(...n: string[]) {
          n.forEach((x) => self._classes.delete(x));
        },
        contains(x: string) {
          return self._classes.has(x);
        },
      };
    }
    get className() {
      return Array.from(this._classes).join(' ');
    }
    set className(v: string) {
      this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === 'class') this.className = v;
      if (k === 'value') this.value = String(v);
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    }
    removeAttribute(k: string) {
      this.attributes.delete(k);
    }
    addEventListener(t: string, fn: Function) {
      if (!this.listeners.has(t)) this.listeners.set(t, new Set());
      this.listeners.get(t)!.add(fn);
    }
    removeEventListener(t: string, fn: Function) {
      this.listeners.get(t)?.delete(fn);
    }
    dispatchEvent(event: any): boolean {
      const evt = event || {};
      if (!evt.target) evt.target = this;
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          evt.currentTarget = cur;
          const s = cur.listeners.get(evt.type);
          if (s) for (const fn of Array.from(s)) fn.call(cur, evt);
        }
        if (evt.cancelBubble) break;
        cur = evt.bubbles ? cur.parentNode : null;
      }
      return !evt.defaultPrevented;
    }
    getBoundingClientRect() {
      return {
        top: 0,
        left: 0,
        bottom: 700,
        right: 1000,
        width: 1000,
        height: 700,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
    }
    getClientRects() {
      return [this.getBoundingClientRect()];
    }
    get offsetWidth() {
      return this.clientWidth;
    }
    get offsetHeight() {
      return this.clientHeight;
    }
    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() {}
    querySelectorAll() {
      return [];
    }
    querySelector() {
      return null;
    }
    getElementsByClassName() {
      return [];
    }
    getElementsByTagName() {
      return [];
    }
  }

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement: (t: string) => new MockElement(t, doc),
    createElementNS: (_ns: string, t: string) => new MockElement(t, doc),
    createTextNode: (txt: string) => {
      const n = new MockNode(3, '#text');
      n.nodeValue = String(txt);
      n.ownerDocument = doc;
      return n;
    },
    createComment: (txt: string) => {
      const n = new MockNode(8, '#comment');
      n.nodeValue = String(txt);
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
    setItem: (k: string, v: string) => {
      storage.set(k, String(v));
    },
    removeItem: (k: string) => {
      storage.delete(k);
    },
    clear: () => {
      storage.clear();
    },
  };

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    HTMLButtonElement: MockElement,
    HTMLDivElement: MockElement,
    HTMLSpanElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    matchMedia: () => ({
      matches: true,
      media: '',
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({
      direction: 'rtl',
      display: 'block',
      width: '1000px',
      height: '700px',
      boxSizing: 'border-box',
      paddingLeft: '0px',
      paddingRight: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      getPropertyValue: () => '0px',
    }),
  };
  doc.defaultView = mockWindow;

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).HTMLButtonElement = MockElement;
  (globalThis as any).HTMLDivElement = MockElement;
  (globalThis as any).HTMLSpanElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).requestAnimationFrame = (cb: Function) => {
    cb(0);
    return 1;
  };
  (globalThis as any).cancelAnimationFrame = () => {};
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const findAll = (root: MockNode, pred: (el: MockElement) => boolean): MockElement[] => {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  };

  return {
    doc,
    findAll,
    findOne: (root: MockNode, testId: string) =>
      findAll(root, (el) => el.getAttribute('data-testid') === testId)[0] ?? null,
    click: (el: MockElement) =>
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        preventDefault() {},
        stopPropagation() {},
      }),
    restore: () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
    },
  };
}

function getReactPropsFromMock(el: any): Record<string, any> | null {
  if (!el) return null;
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? el[key] : null;
}

async function triggerSelectChange(selectEl: any, nextVal: string | number) {
  await act(async () => {
    selectEl.value = String(nextVal);
    const props = getReactPropsFromMock(selectEl);
    props?.onChange?.({ target: selectEl, currentTarget: selectEl });
  });
}

test('Phase2-1 & 5 & 8: Tab 1 renders phoneticRadarAdapter data (no legacy plainCounts/calculatePhoneticStats) and respects denominators & khayshoom separation', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  const expected = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(expected.isSupported, true);
  assert.ok(expected.surah && expected.quranAverage);

  const legacySurah1 = calculatePhoneticStats(
    HAFS_SURAHS.find((s) => s.number === 1)!.letters.plainCounts
  );

  try {
    await act(async () => {
      flushSync(() => {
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
                React.createElement(PhoneticRadarAnalysis, {
                  surahs: HAFS_SURAHS,
                  letterStats: HAFS_LETTER_STATS,
                  selectedSurahNumber: 1,
                  riwayah: 'hafs',
                })
              )
            )
          )
        );
      });
    });

    const supportedEl = dom.findOne(container, 'traits-supported-content');
    assert.ok(supportedEl, 'Tab 1 supported content must render for Hafs');

    // 1) All 8 radar axes reflect adapter counts, denominators, surahPct, and quranPct
    for (const axis of expected.radarAxes) {
      const tile = dom.findOne(container, `radar-axis-stat-${axis.id}`);
      assert.ok(tile, `Missing radar axis stat tile: ${axis.id}`);
      assert.ok(tile.textContent.includes(axis.labelArabic));
      assert.ok(tile.textContent.includes(`${axis.surahPct}%`));
      assert.ok(
        tile.textContent.includes(
          `${axis.surahCount.toLocaleString()} / ${axis.surahDenominator.toLocaleString()}`
        )
      );
      assert.ok(tile.textContent.includes(`القرآن: ${axis.quranPct}%`));
    }

    // 2) All 4 exclusive makharij bars reflect adapter counts, denominators, and sum ~100%
    let makhSum = 0;
    for (const bar of expected.makharijBars) {
      makhSum += expected.surah.makharij[bar.id].exactPercentage;
      const tile = dom.findOne(container, `makhraj-stat-${bar.id}`);
      assert.ok(tile, `Missing makhraj stat tile: ${bar.id}`);
      assert.ok(tile.textContent.includes(bar.labelArabic));
      assert.ok(tile.textContent.includes(`${bar.surahPct}%`));
      assert.ok(
        tile.textContent.includes(
          `${bar.surahCount.toLocaleString()} / ${bar.surahDenominator.toLocaleString()}`
        )
      );
      assert.ok(tile.textContent.includes(`القرآن: ${bar.quranPct}%`));
    }
    assert.ok(Math.abs(makhSum - 100) < 1e-6);

    // 3) Jawf, Leen, Hamza breakdown & Khayshoom separate non-exclusive indicator
    const jawfLeen = dom.findOne(container, 'jawf-leen-breakdown');
    assert.ok(jawfLeen);
    const { jawf } = expected.surah.makharij;
    const { leen, khayshoom } = expected.surah.separateIndicators;
    assert.ok(jawfLeen.textContent.includes(`ألف ${jawf.alifCount.toLocaleString()}`));
    assert.ok(jawfLeen.textContent.includes(`واو مدية ${jawf.wawCount.toLocaleString()}`));
    assert.ok(jawfLeen.textContent.includes(`ياء مدية ${jawf.yaaCount.toLocaleString()}`));
    assert.ok(jawfLeen.textContent.includes(`واو ${leen.waw.toLocaleString()}`));
    assert.ok(jawfLeen.textContent.includes(`ياء ${leen.yaa.toLocaleString()}`));

    const khayshoomEl = dom.findOne(container, 'khayshoom-separate-indicator');
    assert.ok(khayshoomEl);
    assert.ok(khayshoomEl.textContent.includes('متداخل غير حصري'));
    assert.ok(khayshoomEl.textContent.includes(`${khayshoom.overlapPctOfConsonants}%`));
    assert.ok(
      khayshoomEl.textContent.includes(
        `${khayshoom.realizedUnitsCount.toLocaleString()} / ${khayshoom.denominatorConsonants.toLocaleString()}`
      )
    );

    const radarCard = dom.findOne(container, 'traits-radar-card');
    assert.ok(radarCard);
    assert.ok(
      radarCard.textContent.includes(
        `${expected.surah.denominators.consonantUnits.toLocaleString()} وحدة صامتة محققة`
      )
    );
    assert.ok(
      radarCard.textContent.includes(
        `الهمزة المحققة: ${expected.surah.hamzaBreakdown.effectiveHamzaCount.toLocaleString()}`
      )
    );

    // 4) Legacy orthographic plainCounts & calculatePhoneticStats must NOT leak into Tab 1
    assert.notEqual(
      legacySurah1.totalLetters,
      expected.surah.denominators.consonantUnits,
      'Legacy orthographic letter count differs from phonetic consonant units'
    );
    assert.equal(
      supportedEl.textContent.includes(`${legacySurah1.totalLetters.toLocaleString()} / `),
      false,
      'Legacy denominator must not appear in Tab 1'
    );
    assert.equal(
      supportedEl.textContent.includes('الغنة الذاتية'),
      false,
      'Legacy axis 8 (الغنة الذاتية) must not appear in Tab 1'
    );
    assert.equal(
      container.textContent.includes('المعيار الإحصائي الكتابي النشط'),
      false,
      'Legacy plainCounts statistical-standards coverage banner must not appear'
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('Phase2-2 & 3 & 7 & 9: Switching surahs (1 -> 112 -> 2) and pauseMode (waqf <-> wasl) updates metrics, Quran average, and coverage breakdowns cleanly', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  const s1Waqf = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const s1Wasl = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  const s112Waqf = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 112,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const s2Waqf = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 2,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  assert.ok(s1Waqf.surah && s1Wasl.surah && s112Waqf.surah && s2Waqf.surah);
  assert.ok(s1Waqf.quranAverage && s1Wasl.quranAverage);

  try {
    await act(async () => {
      flushSync(() => {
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
                React.createElement(PhoneticRadarAnalysis, {
                  surahs: HAFS_SURAHS,
                  letterStats: HAFS_LETTER_STATS,
                  selectedSurahNumber: 1,
                  riwayah: 'hafs',
                })
              )
            )
          )
        );
      });
    });

    // Surah 1 Waqf baseline
    assert.ok(dom.findOne(container, 'traits-reading-context-banner')!.textContent.includes('الوقف على رؤوس الآي (waqf)'));
    assert.ok(
      dom
        .findOne(container, 'makhraj-stat-halq')!
        .textContent.includes(
          `${s1Waqf.surah.makharij.halq.count.toLocaleString()} / ${s1Waqf.surah.denominators.makharijUnits.toLocaleString()}`
        )
    );
    assert.ok(
      dom
        .findOne(container, 'traits-radar-card')!
        .textContent.includes(`${s1Waqf.quranAverage.denominators.consonantUnits.toLocaleString()} وحدة في المصحف بوضع الوقف`)
    );

    // Switch to continuous (Wasl): Halq & Shiddah drop by exact 3 realized Hamzat Wasl in Surah 1; Quran average also switches to continuous denominator
    const continuousBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('الوصل التام')
    )[0];
    assert.ok(continuousBtn);
    await act(async () => {
      dom.click(continuousBtn);
    });

    assert.ok(dom.findOne(container, 'traits-reading-context-banner')!.textContent.includes('الوصل التام (wasl)'));
    assert.equal(
      dom.findOne(container, 'traits-reading-context-banner')!.textContent.includes('الوقف على رؤوس الآي (waqf)'),
      false,
      'Must not keep previous waqf label after switching to wasl'
    );
    const halqWaslTile = dom.findOne(container, 'makhraj-stat-halq')!;
    assert.ok(
      halqWaslTile.textContent.includes(
        `${s1Wasl.surah.makharij.halq.count.toLocaleString()} / ${s1Wasl.surah.denominators.makharijUnits.toLocaleString()}`
      )
    );
    assert.equal(
      halqWaslTile.textContent.includes(
        `${s1Waqf.surah.makharij.halq.count.toLocaleString()} / ${s1Waqf.surah.denominators.makharijUnits.toLocaleString()}`
      ),
      false,
      'Must not leave previous waqf Halq count visible'
    );
    assert.ok(
      dom
        .findOne(container, 'traits-radar-card')!
        .textContent.includes(`${s1Wasl.quranAverage.denominators.consonantUnits.toLocaleString()} وحدة في المصحف بوضع الوصل`)
    );

    // Switch back to Waqf then switch Surah -> 112 (Al-Ikhlas)
    const waqfBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.includes('الوقف على رؤوس الآي')
    )[0];
    await act(async () => {
      dom.click(waqfBtn);
    });

    const surahSelect = dom.findAll(container, (el) => el.tagName === 'SELECT')[0];
    await triggerSelectChange(surahSelect, 112);

    assert.ok(
      dom
        .findOne(container, 'traits-radar-card')!
        .textContent.includes(`${s112Waqf.surah.denominators.consonantUnits.toLocaleString()} وحدة صامتة محققة`)
    );
    assert.equal(
      dom
        .findOne(container, 'traits-radar-card')!
        .textContent.includes(`${s1Waqf.surah.denominators.consonantUnits.toLocaleString()} وحدة صامتة محققة`),
      false,
      'Stale Surah 1 denominator must disappear when switching to Surah 112'
    );

    // Switch Surah -> 2 (Al-Baqarah): check coverage panel (emitted, realized, unresolvedBreakdown, excludedBreakdown for Muqatta'at, adapterFallbackCount)
    await triggerSelectChange(surahSelect, 2);

    const coveragePanel = dom.findOne(container, 'traits-coverage-panel')!;
    assert.ok(coveragePanel.textContent.includes(s2Waqf.surah.coverage.totalUnitsEmitted.toLocaleString()));
    assert.ok(coveragePanel.textContent.includes(`محققة: ${s2Waqf.surah.coverage.totalRealizedUnits.toLocaleString()}`));
    assert.ok(coveragePanel.textContent.includes(`حالات الرجوع الاحتياطي${s2Waqf.surah.coverage.adapterFallbackCount.toLocaleString()}`));

    assert.ok(s2Waqf.surah.coverage.unresolvedCount > 0);
    assert.ok(s2Waqf.surah.coverage.excludedCount > 0);
    const unresolvedBox = dom.findOne(container, 'traits-unresolved-breakdown');
    const excludedBox = dom.findOne(container, 'traits-excluded-breakdown');
    assert.ok(unresolvedBox, 'Unresolved breakdown must render for Surah 2');
    assert.ok(excludedBox, 'Excluded breakdown must render for Surah 2 Muqattaat');
    assert.ok(unresolvedBox.textContent.includes(s2Waqf.surah.coverage.unresolvedBreakdown[0].reason));
    assert.ok(excludedBox.textContent.includes(s2Waqf.surah.coverage.excludedBreakdown[0].reason));
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('Phase2-4: Unsupported riwayah (warsh and unspecified) blocks Tab 1 completely with no stale Hafs or fake zeros', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  let corpusApi!: ReturnType<typeof useQuranCorpus>;
  let setExplicitRiwayah!: React.Dispatch<React.SetStateAction<TajweedRiwayahInput | undefined>>;

  const Harness: React.FC = () => {
    corpusApi = useQuranCorpus();
    const [explicitRiwayah, setR] = React.useState<TajweedRiwayahInput | undefined>(undefined);
    setExplicitRiwayah = setR;
    const isMadani = corpusApi.activeMushaf === 'madani';
    return React.createElement(PhoneticRadarAnalysis, {
      surahs: isMadani ? WARSH_SURAHS : HAFS_SURAHS,
      letterStats: isMadani ? WARSH_LETTER_STATS : HAFS_LETTER_STATS,
      selectedSurahNumber: 1,
      riwayah: explicitRiwayah ?? (isMadani ? 'warsh' : 'hafs'),
    });
  };

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(StatisticalStandardsProvider, null, React.createElement(Harness))
            )
          )
        );
      });
    });

    assert.ok(dom.findOne(container, 'traits-supported-content'));
    assert.equal(dom.findOne(container, 'traits-unsupported-riwayah-notice'), null);

    // Switch to Warsh
    await act(async () => {
      corpusApi.setActiveMushaf('madani');
    });
    const warshNotice = dom.findOne(container, 'traits-unsupported-riwayah-notice');
    assert.ok(warshNotice);
    assert.ok(warshNotice.textContent.includes('حفص'));
    assert.ok(warshNotice.textContent.includes('ورش'));
    assert.equal(dom.findOne(container, 'traits-supported-content'), null);
    assert.equal(dom.findOne(container, 'traits-radar-card'), null);
    assert.equal(dom.findOne(container, 'makharij-distribution-card'), null);
    assert.equal(container.textContent.includes('رادار صفات ومخارج الحروف الذاتية'), false);

    // Switch back to Hafs then test 'unspecified'
    await act(async () => {
      corpusApi.setActiveMushaf('kufi');
    });
    assert.ok(dom.findOne(container, 'traits-supported-content'));

    await act(async () => {
      setExplicitRiwayah('unspecified');
    });
    assert.ok(dom.findOne(container, 'traits-unsupported-riwayah-notice'));
    assert.equal(dom.findOne(container, 'traits-supported-content'), null);
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('Phase2-6: Changing StatisticalStandardsContext profiles produces zero change in Tab 1 output', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  let stdApi!: ReturnType<typeof useStatisticalStandards>;

  const Harness: React.FC = () => {
    stdApi = useStatisticalStandards();
    return React.createElement(PhoneticRadarAnalysis, {
      surahs: HAFS_SURAHS,
      letterStats: HAFS_LETTER_STATS,
      selectedSurahNumber: 1,
      riwayah: 'hafs',
    });
  };

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(StatisticalStandardsProvider, null, React.createElement(Harness))
            )
          )
        );
      });
    });

    const getMetricsSnapshot = () => {
      const ids = [
        'traits-reading-context-banner',
        'radar-axis-stat-shiddah',
        'radar-axis-stat-bayniyyah',
        'radar-axis-stat-rakhawah',
        'radar-axis-stat-hams',
        'radar-axis-stat-jahr',
        'radar-axis-stat-istiila',
        'radar-axis-stat-itbaq',
        'radar-axis-stat-safeer',
        'makhraj-stat-lisan',
        'makhraj-stat-shafatan',
        'makhraj-stat-halq',
        'makhraj-stat-jawf',
        'jawf-leen-breakdown',
        'khayshoom-separate-indicator',
        'traits-strength-flow',
        'traits-summary-cards',
        'traits-coverage-panel',
      ];
      return ids.map((id) => `${id}:${dom.findOne(container, id)?.textContent ?? ''}`).join('\n');
    };
    const baselineSnapshot = getMetricsSnapshot();
    assert.ok(baselineSnapshot.length > 200);

    for (const profile of BUILT_IN_PROFILES) {
      await act(async () => {
        stdApi.setActiveProfileId(profile.id);
      });
      assert.equal(stdApi.activeProfile.id, profile.id);
      assert.equal(
        getMetricsSnapshot(),
        baselineSnapshot,
        `Statistical standard profile ${profile.id} must NOT alter Tab 1 phonetic output`
      );
    }
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('Phase2-7 (unavailable Quran average guard) & Phase2-10 (Tab 3 phonetic_units untouched)', async () => {
  // 7b: Adapter returns corpusStatus.isAvailable = false and quranAverage = null when corpus unavailable
  const partialNoCorpus = buildPhoneticRadarAndMakharijAnalysis({
    surahAyahs: HAFS_CORPUS[0].ayahs.slice(0, 3),
    surahNumber: 1,
    hafsCorpus: undefined,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
    surahScope: 'explicit_partial_ayahs',
  });
  assert.equal(partialNoCorpus.isSupported, true);
  assert.equal(partialNoCorpus.corpusStatus.isAvailable, false);
  assert.equal(partialNoCorpus.quranAverage, null);
  assert.ok(partialNoCorpus.radarAxes.every((a) => a.quranPct === null && a.quranDenominator === null));

  // 10: Tab 3 (phonetic_units) continues operating cleanly after Tab 1 refactor
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  try {
    await act(async () => {
      flushSync(() => {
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
                React.createElement(PhoneticRadarAnalysis, {
                  surahs: HAFS_SURAHS,
                  letterStats: HAFS_LETTER_STATS,
                  selectedSurahNumber: 112,
                  riwayah: 'hafs',
                })
              )
            )
          )
        );
      });
    });

    assert.ok(dom.findOne(container, 'traits-supported-content'));

    const unitsTabBtn = dom.findAll(
      container,
      (el) => el.tagName === 'BUTTON' && el.textContent.trim() === 'الوحدات الصوتية'
    )[0];
    assert.ok(unitsTabBtn);
    await act(async () => {
      dom.click(unitsTabBtn);
    });

    const explorer = dom.findOne(container, 'phonetic-units-explorer');
    assert.ok(explorer, 'Tab 3 PhoneticUnitsExplorer must still mount and render untouched');
    assert.ok(explorer.textContent.includes('مختبر الوحدات الصوتية النصية'));
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});
